import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { SystemMessage } from "@earendil-works/pi-ai";
import { loadDefinitions } from "../definitions.ts";
import { delegationContext, T3_ROLE_OPERATIONS_GUIDANCE } from "../guidance.ts";
import type { T3RoleRuntime } from "./bootstrap.ts";

const CALLER_SECTION = "t3-role-caller";
const BRIDGE_SECTION = "t3_code_orchestration";

export const T3_EXTERNAL_CLIENT_GUIDANCE = `## T3 subscription clients

The orchestrator selects Antigravity or ccyl before dispatch. Use orchestrator_capabilities for the instance's advertised family, release and options. Use generic delegate_task, not t3_delegate_role, Pi OAuth or shell launch. External clients do not inherit Pi role enforcement; disclose the client and do not bypass a failed named role. The orchestrator provides any external Opus council seat to the coordinator.

Use target.providerInstanceId: "ccyl" for its subscription, not Bedrock. "ccyl Opus high" uses its advertised Opus with target.options.effort: "high"; "use ccyl" alone uses that instance's effective model/effort. Ask if explicit settings cannot resolve; never substitute a requested provider. For Antigravity use only advertised options. Default routing advances only before work starts on unavailable launch or confirmed quota exhaustion. Use background delivery when independent work remains.`;

/** The installed bridge owns this section. Scope its generic routing, not its tools. */
export function scopedT3BridgeGuidance(section: string): string {
  return section.replace(/^(- Subagents:)[^\n]*/m,
    "- Generic delegation: use delegate_task for an untyped T3 child only when generic delegation is intended. Named Pi roles always use t3_delegate_role with the profile's frozen role policy, including same-provider and background work. Never bypass a failed role launch with generic delegation.")
    .replace("## T3 Code orchestration", "## Generic T3 Code operations (not named-role routing)");
}

/** Request-only projection runs after all before_agent_start hooks, including a late bridge. */
export function projectT3Guidance(message: SystemMessage, roleBound: boolean): SystemMessage {
  if (!message.sections) return message;
  const sections = { ...message.sections };
  if (roleBound) {
    // Remove old patches as well as this turn's contribution, without touching project context.
    delete sections[BRIDGE_SECTION];
    delete sections[CALLER_SECTION];
    delete sections.skills;
  } else if (typeof sections[BRIDGE_SECTION] === "string") {
    sections[BRIDGE_SECTION] = scopedT3BridgeGuidance(sections[BRIDGE_SECTION]);
  }
  return { ...message, sections };
}

/** Entry wiring is owned by extensions/t3-subagents.ts. No native/Herdr registration. */
export function registerT3RoleGuidance(pi: ExtensionAPI, runtime: T3RoleRuntime): void {
  pi.on("before_agent_start", (event, ctx) => {
    if (runtime.binding()) { delete event.systemPromptOptions.sections[CALLER_SECTION]; return; }
    const catalog = loadDefinitions(ctx.cwd, ctx.isProjectTrusted(), getAgentDir());
    event.systemPromptOptions.sections[CALLER_SECTION] = `${delegationContext({ audience: "caller", definitions: catalog.agents, backend: "t3" })}\n\n## Named Pi roles in T3\n\n${T3_ROLE_OPERATIONS_GUIDANCE}\n\n${T3_EXTERNAL_CLIENT_GUIDANCE}`;
  });
  pi.on("context_with_system", event => ({
    messages: event.messages.map(message => message.role === "system" ? projectT3Guidance(message, Boolean(runtime.binding())) : message),
  }));
}
