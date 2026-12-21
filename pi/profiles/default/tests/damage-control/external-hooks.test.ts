import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseApplyPatch, runExternalHook, type EvaluateOptions } from "../../lib/damage-control/external-hooks.ts";
import { loadPolicy } from "../../lib/damage-control/policy.ts";

const profile = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const hookScript = resolve(profile, "../../../scripts/damage-control-hook.mjs");
let options: EvaluateOptions;
let winOptions: EvaluateOptions;
let root: string;
let home: string;

beforeAll(async () => {
  root = mkdtempSync(resolve(tmpdir(), "dc-external-hooks-"));
  home = resolve(root, "home");
  for (const dir of [".git", "src", ".tmp", "home/.ssh"]) mkdirSync(resolve(root, dir), { recursive: true });
  writeFileSync(resolve(root, "src/app.ts"), "export const value = 1;\n");
  writeFileSync(resolve(root, ".git/HEAD"), "ref: refs/heads/main\n");
  writeFileSync(resolve(home, ".ssh/id_ed25519"), "fake");
  const loadedPolicy = await loadPolicy(profile);
  const base = { profile, home, realpath: async (target: string) => target, loadedPolicy };
  options = { ...base, platform: process.platform === "win32" ? "win32" : "posix" };
  winOptions = { ...base, platform: "win32" };
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

// Shapes captured from a live Codex 0.179 PreToolUse run.
const codex = async (tool_name: string, command: string, opts = options, extra: Record<string, unknown> = {}) => {
  const out = await runExternalHook("codex", JSON.stringify({ hook_event_name: "PreToolUse", tool_name, tool_input: { command }, cwd: root, tool_use_id: "call_1", ...extra }), opts);
  return out ? JSON.parse(out).hookSpecificOutput.permissionDecision : "allow";
};
const agy = async (name: string, args: Record<string, unknown>, opts = options) =>
  JSON.parse(await runExternalHook("antigravity", JSON.stringify({ toolCall: { id: "t1", name, args }, cwd: root }), opts)).decision;

describe("parseApplyPatch", () => {
  it("extracts add, empty add, update, move, and delete operations", () => {
    expect(parseApplyPatch("*** Begin Patch\n*** Add File: a.ts\n+x\n*** Add File: e.txt\n*** Update File: o.ts\n*** Move to: n.ts\n@@\n-a\n+b\n*** Delete File: d.ts\n*** End Patch")).toEqual([
      { operation: "write", path: "a.ts" }, { operation: "truncate", path: "e.txt" },
      { operation: "write", path: "o.ts" }, { operation: "delete", path: "o.ts" }, { operation: "write", path: "n.ts" },
      { operation: "delete", path: "d.ts" },
    ]);
  });
});

describe("Codex hook", () => {
  it("denies hard blocks and passes user and review rules to Codex", async () => {
    expect(await codex("Bash", "git push --force")).toBe("deny");
    expect(await codex("Bash", "Remove-Item -Recurse -Force C:\\Users", winOptions)).toBe("deny");
    for (const command of ["echo hello", "git push --force-with-lease", "rm -rf build"]) expect(await codex("Bash", command)).toBe("allow");
    expect(await codex("web_search", "docs")).toBe("allow");
  });

  it("denies repository-root recursive grep only", async () => {
    expect(await codex("Bash", "grep -rn needle .")).toBe("deny");
    expect(await codex("Bash", "grep -rn needle src")).toBe("allow");
  });

  it("checks apply_patch targets, including move sources", async () => {
    expect(await codex("apply_patch", "*** Begin Patch\n*** Update File: src/app.ts\n@@\n-1\n+2\n*** End Patch")).toBe("allow");
    expect(await codex("apply_patch", `*** Begin Patch\n*** Add File: ${home}/.ssh/id_ed25519\n+k\n*** End Patch`)).toBe("deny");
    expect(await codex("apply_patch", "*** Begin Patch\n*** Update File: .git/HEAD\n*** Move to: src/head\n*** End Patch")).toBe("deny");
  });

  it("skips filesystem lookups for remote targets", async () => {
    let looked = false;
    const remote = { ...options, realpath: async (target: string) => { looked = true; return target; } };
    expect(await codex("apply_patch", "*** Begin Patch\n*** Update File: src/app.ts\n+x\n*** End Patch", remote, { tool_target_is_remote: true })).toBe("allow");
    expect(looked).toBe(false);
  });

  it("fails closed on malformed input", async () => {
    expect(JSON.parse(await runExternalHook("codex", "not-json", options)).hookSpecificOutput.permissionDecision).toBe("deny");
  });
});

describe("Antigravity hook", () => {
  it("maps block to deny, user to force_ask, and review to allow", async () => {
    expect(await agy("run_command", { CommandLine: "git push --force" })).toBe("deny");
    expect(await agy("read_file", { Path: resolve(home, ".ssh/config") })).toBe("force_ask");
    expect(await agy("run_command", { CommandLine: "rm -rf build" })).toBe("allow");
  });

  it("checks read_file, write_file, and edit_file targets", async () => {
    expect(await agy("read_file", { Path: resolve(home, ".ssh/id_ed25519") })).toBe("deny");
    expect(await agy("read_file", { Path: resolve(root, "src/app.ts"), StartLine: 1, EndLine: 2 })).toBe("allow");
    expect(await agy("write_file", { Path: resolve(home, ".bashrc"), Content: "x", Overwrite: true })).toBe("deny");
    expect(await agy("write_file", { Path: resolve(root, "src/new.ts"), Content: "ok", Overwrite: false })).toBe("allow");
    expect(await agy("edit_file", { Path: resolve(root, "src/app.ts"), Target: "1", Replacement: "2" })).toBe("allow");
    expect(await agy("edit_file", { Path: resolve(home, ".ssh/id_ed25519"), Edits: JSON.stringify([{ Target: "fake", Replacement: "x" }]) })).toBe("deny");
  });

  it("fails closed on malformed input", async () => {
    expect(JSON.parse(await runExternalHook("antigravity", "{}", options)).decision).toBe("deny");
  });
});

describe("damage-control-hook.mjs", () => {
  it("runs under node and rejects an unknown harness", () => {
    const run = (args: string[], input: string) => spawnSync(process.execPath, [hookScript, ...args], { input, encoding: "utf8", timeout: 30_000 });
    const denied = run(["--harness", "codex"], JSON.stringify({ tool_name: "Bash", tool_input: { command: "git push --force" }, cwd: root }));
    expect(denied.status).toBe(0);
    expect(JSON.parse(denied.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
    expect(run(["--harness", "other"], "{}").status).not.toBe(0);
  });
});
