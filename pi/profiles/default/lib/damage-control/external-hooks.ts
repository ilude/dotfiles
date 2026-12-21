import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { adapt } from "./adapters.ts";
import { analyzeRequest } from "./analysis.ts";
import { decide } from "./engine.ts";
import { canonicalize, nativeRealpath, pathMatches, type PathFacts } from "./paths.ts";
import { loadPolicy } from "./policy.ts";
import { isRepoRootRecursiveGrep, ROOT_GREP_REASON } from "./root-grep.ts";
import type { Decision, RuleMatch } from "./types.ts";

// Payload shapes come from live captures: Codex 0.179 PreToolUse and Antigravity transcripts plus agy's hooks.md.
export type Harness = "codex" | "antigravity";
type Tool = "bash" | "powershell" | "read" | "write" | "edit";
type Policy = Awaited<ReturnType<typeof loadPolicy>>;
export type EvaluateOptions = { profile?: string; platform?: "win32" | "posix"; home?: string; realpath?: PathFacts["realpath"]; loadedPolicy?: Policy };
export type ApplyPatchOp = { operation: "write" | "truncate" | "delete"; path: string };
type Verdict = { outcome: "allow" | "block" | "user"; reason: string };

const DEFAULT_PROFILE = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ALLOW: Verdict = { outcome: "allow", reason: "" };

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected a JSON object");
  return value as Record<string, unknown>;
}

function text(value: unknown, what: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Missing ${what}`);
  return value;
}

export function parseApplyPatch(patchText: string): ApplyPatchOp[] {
  const lines = patchText.replace(/\r\n?/g, "\n").split("\n");
  const ops: ApplyPatchOp[] = [];
  for (let i = 0; i < lines.length; i++) {
    const header = /^\*\*\* (Add|Update|Delete) File: (.*)$/.exec(lines[i]);
    if (!header) continue;
    const [, kind, path] = header;
    if (!path.trim()) throw new Error("Blank path in apply_patch header");
    if (kind === "Add") {
      let content = 0;
      for (; i + 1 < lines.length && !lines[i + 1].startsWith("*** "); i++) if (lines[i + 1].startsWith("+")) content += lines[i + 1].length - 1;
      ops.push({ operation: content ? "write" : "truncate", path: path.trim() });
    } else if (kind === "Delete") {
      ops.push({ operation: "delete", path: path.trim() });
    } else {
      ops.push({ operation: "write", path: path.trim() });
      const move = /^\*\*\* Move to: (.*)$/.exec(lines[i + 1] ?? "");
      if (move) {
        if (!move[1].trim()) throw new Error("Blank path in apply_patch Move to header");
        ops.push({ operation: "delete", path: path.trim() }, { operation: "write", path: move[1].trim() });
        i++;
      }
    }
  }
  if (!ops.length) throw new Error("No file operations found in apply_patch input");
  return ops;
}

function facts(cwd: string, options: EvaluateOptions | undefined, remote = false): PathFacts {
  const resolved = resolve(cwd);
  return {
    platform: options?.platform ?? (process.platform === "win32" ? "win32" : "posix"),
    home: options?.home ?? homedir(),
    cwd: resolved,
    profile: options?.profile ?? DEFAULT_PROFILE,
    repo: resolved,
    realpath: remote ? async target => target : (options?.realpath ?? nativeRealpath),
  };
}

function verdict(decision: Decision): Verdict {
  return decision.outcome === "block" || decision.outcome === "user" ? { outcome: decision.outcome, reason: decision.reason ?? "" } : ALLOW;
}

async function evaluateTool(tool: Tool, input: Record<string, unknown>, pathFacts: PathFacts, loaded: Policy, callId: string): Promise<Verdict> {
  const adapted = adapt(tool, callId, input, pathFacts.cwd);
  if (adapted.status !== "adapted") throw new Error(adapted.status === "unsupported" ? adapted.reason : `Unsupported tool ${adapted.tool}`);
  const { analysis } = await analyzeRequest(adapted.request, pathFacts, { wasCreated: () => false, wasDockerCreated: () => false }, loaded);
  if (await isRepoRootRecursiveGrep(analysis)) return { outcome: "block", reason: ROOT_GREP_REASON };
  return verdict(decide(analysis, {
    callId, operation: tool, operator: [], omissions: [],
    pendingCall: { tool, input: adapted.request.input, cwd: adapted.request.cwd },
    untrusted: { effects: analysis.effects, matches: analysis.matches, uncertainties: analysis.uncertainties },
  }));
}

async function evaluatePatch(patchText: string, pathFacts: PathFacts, loaded: Policy, callId: string): Promise<Verdict> {
  const matches: RuleMatch[] = [];
  for (const [index, op] of parseApplyPatch(patchText).entries()) {
    const canonical = await canonicalize(op.path, pathFacts);
    if (canonical.status !== "resolved") throw new Error(`Cannot resolve apply_patch target ${op.path}: ${canonical.reason}`);
    for (const operation of op.operation === "truncate" ? ["truncate", "write"] as const : [op.operation]) {
      matches.push(...pathMatches(canonical.path, operation, loaded.policy.paths, pathFacts, `${callId}:patch:${index}`));
    }
  }
  const blocks = [...new Set(matches.filter(m => m.applicability === "confirmed" && m.action === "block").map(m => `- ${m.reason}`))];
  return blocks.length ? { outcome: "block", reason: blocks.join("\n") } : ALLOW;
}

async function evaluateCodex(data: Record<string, unknown>, options?: EvaluateOptions): Promise<Verdict> {
  if (data.tool_name !== "Bash" && data.tool_name !== "apply_patch") return ALLOW;
  const input = record(data.tool_input);
  const command = text(input.command, `${data.tool_name} tool_input.command`);
  const pathFacts = facts(text(data.cwd, "cwd"), options, data.tool_target_is_remote === true);
  const loaded = options?.loadedPolicy ?? await loadPolicy(pathFacts.profile);
  const callId = typeof data.tool_use_id === "string" ? data.tool_use_id : "codex-hook";
  // Codex has no "ask" decision; user and review rules fall through to Codex's own approval mode.
  if (data.tool_name === "apply_patch") return evaluatePatch(command, pathFacts, loaded, callId);
  const result = await evaluateTool(pathFacts.platform === "win32" ? "powershell" : "bash", { command }, pathFacts, loaded, callId);
  return result.outcome === "block" ? result : ALLOW;
}

function antigravityEdits(args: Record<string, unknown>): Array<{ oldText: unknown; newText: unknown }> {
  if (args.Edits === undefined) return [{ oldText: args.Target, newText: args.Replacement }];
  const edits = typeof args.Edits === "string" ? JSON.parse(args.Edits) : args.Edits;
  if (!Array.isArray(edits) || !edits.length) throw new Error("Invalid edit_file Edits");
  return edits.map(edit => ({ oldText: record(edit).Target, newText: record(edit).Replacement }));
}

async function evaluateAntigravity(data: Record<string, unknown>, options?: EvaluateOptions): Promise<Verdict> {
  const call = record(data.toolCall);
  const name = text(call.name, "toolCall.name");
  const args = call.args === undefined ? {} : record(call.args);
  const pathFacts = facts(text(data.cwd, "cwd"), options);
  const callId = typeof call.id === "string" ? call.id : "antigravity-hook";
  const run = async (tool: Tool, input: Record<string, unknown>) =>
    evaluateTool(tool, input, pathFacts, options?.loadedPolicy ?? await loadPolicy(pathFacts.profile), callId);
  switch (name) {
    case "run_command": return run(pathFacts.platform === "win32" ? "powershell" : "bash", { command: text(args.CommandLine, "CommandLine") });
    case "read_file": case "view_file": return run("read", { path: text(args.Path ?? args.AbsolutePath, "Path") });
    case "write_file": return run("write", { path: text(args.Path, "Path"), content: typeof args.Content === "string" ? args.Content : "" });
    case "edit_file": return run("edit", { path: text(args.Path, "Path"), edits: antigravityEdits(args) });
    default: return ALLOW;
  }
}

function format(harness: Harness, result: Verdict): string {
  const reason = result.reason.slice(0, 3000);
  if (harness === "antigravity") {
    if (result.outcome === "block") return JSON.stringify({ decision: "deny", reason });
    if (result.outcome === "user") return JSON.stringify({ decision: "force_ask", reason: `Damage Control requires operator confirmation:\n${reason}` });
    return JSON.stringify({ decision: "allow" });
  }
  return result.outcome === "block"
    ? JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } })
    : "";
}

export async function runExternalHook(harness: Harness, rawInput: string, options?: EvaluateOptions): Promise<string> {
  try {
    const data = record(JSON.parse(rawInput));
    return format(harness, await (harness === "codex" ? evaluateCodex(data, options) : evaluateAntigravity(data, options)));
  } catch (error) {
    return format(harness, { outcome: "block", reason: `Damage Control failed closed: ${error instanceof Error ? error.message : String(error)}` });
  }
}
