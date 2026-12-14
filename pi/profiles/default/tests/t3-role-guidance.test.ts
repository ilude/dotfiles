import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtensionAPI, Skill } from "@earendil-works/pi-coding-agent";
import type { SystemMessage } from "@earendil-works/pi-ai";
import { getCurrentSystemPrompt } from "@earendil-works/pi-ai";
import { buildSystemPromptSections } from "../node_modules/@earendil-works/pi-coding-agent/dist/core/system-prompt.js";
import { loadDefinitions } from "../lib/subagents/definitions.ts";
import { composedAgentPrompt, delegationContext, T3_ROLE_OPERATIONS_GUIDANCE } from "../lib/subagents/guidance.ts";
import { resolveRoleSnapshot } from "../lib/subagents/authority.ts";
import { projectT3Guidance, registerT3RoleGuidance, T3_EXTERNAL_CLIENT_GUIDANCE } from "../lib/subagents/t3/guidance.ts";
import type { T3RoleRuntime } from "../lib/subagents/t3/bootstrap.ts";
import { createMockPi } from "./helpers/mock-pi.ts";

const profile = fileURLToPath(new URL("../", import.meta.url));
const catalog = loadDefinitions(profile, false, profile).agents;
// Contract fixture for the installed bridge's named section. No live generated file dependency.
const bridge = "## T3 Code orchestration\n\n- Subagents: use your native tool when the child uses your provider. Use delegate_task for another provider.\n- Every new delegate review or re-check is a new delegate_task.\n- In your reply, mention a thread by its link, verbatim.\n\n### Visuals and preview\nKeep generic visual behavior.";
afterEach(() => vi.unstubAllEnvs());
const names = (text: string) => [...text.matchAll(/^- ([^:]+):/gm)].map(match => match[1]);
function render(sections: Record<string, string>, skills: Skill[] = []): SystemMessage {
  return { role: "system", content: "", timestamp: 0, sections: buildSystemPromptSections({ cwd: profile, selectedTools: ["read"], sections, skills, contextFiles: [{ path: "/project/AGENTS.md", content: "ACTUAL_PROJECT_CONTEXT_TRUST_UNCHANGED" }] }) } satisfies SystemMessage;
}
function caller() {
  return render({ "t3-role-caller": `${delegationContext({ audience: "caller", definitions: catalog, backend: "t3" })}\n\n${T3_ROLE_OPERATIONS_GUIDANCE}\n\n${T3_EXTERNAL_CLIENT_GUIDANCE}`, t3_code_orchestration: bridge });
}

describe("T3 full request guidance composition", () => {
  it("selects backend prompt at snapshot resolution without changing shared definitions or native composition", () => {
    const original = structuredClone([...catalog]);
    for (const name of ["developer", "teamlead", "strategist", "council", "integrator"]) {
      const role = catalog.get(name)!;
      const snapshot = resolveRoleSnapshot({ agent: name, backend: "t3", profile, cwd: profile, projectTrusted: false, model: "fixture/model" });
      expect(snapshot.prompt).toBe(composedAgentPrompt(role, catalog, undefined, "t3"));
      expect(snapshot.prompt).not.toMatch(/`subagent`|\bsubagent_control\b|\bsubagent_parent\b|cancel-question action|process and pane/);
      expect(snapshot.backendTools).not.toContain("subagent");
      expect(composedAgentPrompt(role, catalog)).toContain(role.prompt);
    }
    expect([...catalog]).toEqual(original);
  });

  it("gives the caller one deterministic catalog and preserves generic root tools/context without native routing", () => {
    const full = getCurrentSystemPrompt([projectT3Guidance(caller(), false)]);
    expect(names(full).filter(name => catalog.has(name))).toEqual([...catalog.keys()].sort());
    expect(full).toContain("t3_delegate_role");
    expect(full).toContain("ACTUAL_PROJECT_CONTEXT_TRUST_UNCHANGED");
    expect(full).toContain("delegate_task");
    expect(full).toContain("Keep generic visual behavior");
    expect(full).not.toContain("use your native tool");
    for (const role of catalog.values()) expect(full).not.toContain(role.prompt);
    expect(delegationContext({ audience: "caller", definitions: new Map([...catalog].reverse()), backend: "t3" })).toBe(delegationContext({ audience: "caller", definitions: catalog, backend: "t3" }));
  });

  it.each(["developer", "teamlead", "council", "strategist", "integrator"])("renders %s with only its policy, permitted roles and selected skills, including old system patches", name => {
    const role = catalog.get(name)!;
    const prompt = composedAgentPrompt(role, catalog, ["developer", "reviewer"], "t3");
    const selectedSkill = readFileSync(`${profile}/skills/testing/SKILL.md`, "utf8");
    const message = render({ "subagent-role": prompt, "selected-role-skills": selectedSkill, t3_code_orchestration: bridge, "t3-role-caller": "UNRELATED_ROOT_CATALOG" }, [{ name: "unrelated", description: "UNRELATED_SKILL_CATALOG", filePath: "/unrelated/SKILL.md", baseDir: "/unrelated", disableModelInvocation: false, sourceInfo: { path: "/unrelated/SKILL.md", source: "fixture", scope: "temporary", origin: "top-level" } }]);
    const messages = [caller(), message].map(item => projectT3Guidance(item, true));
    const full = getCurrentSystemPrompt(messages);
    expect(full).toContain("ACTUAL_PROJECT_CONTEXT_TRUST_UNCHANGED");
    expect(full).toContain(role.prompt);
    expect(full).toContain(selectedSkill);
    expect(full).not.toContain(T3_EXTERNAL_CLIENT_GUIDANCE);
    for (const other of catalog.values()) if (other !== role) expect(full).not.toContain(other.prompt);
    expect(full).not.toMatch(/UNRELATED_ROOT_CATALOG|UNRELATED_SKILL_CATALOG|T3 Code orchestration|Generic T3 Code operations|use your native tool/);
  });
});
