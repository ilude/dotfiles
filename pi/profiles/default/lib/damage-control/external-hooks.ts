import { access, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { samePlatformPath } from "../path-identity.ts";
import { adapt } from "./adapters.ts";
import { analyzeRequest } from "./analysis.ts";
import { decide } from "./engine.ts";
import { canonicalize, nativeRealpath, pathMatches, type PathFacts } from "./paths.ts";
import { loadPolicy } from "./policy.ts";
import { requireGrammars } from "./shell.ts";
import type { Analysis, Evidence, RuleMatch } from "./types.ts";

export type Harness = "codex" | "antigravity";

export type EvaluateOptions = {
  profile?: string;
  platform?: "win32" | "posix";
  home?: string;
  realpath?: PathFacts["realpath"];
  loadedPolicy?: Awaited<ReturnType<typeof loadPolicy>>;
};

export type ApplyPatchOp = {
  operation: "write" | "truncate" | "delete";
  path: string;
};

const DEFAULT_PROFILE = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CODEX_SHELL_TOOLS = new Set(["Bash", "shell", "exec_command", "shell_command"]);
const CREATION_FACTS = { wasCreated: () => false, wasDockerCreated: () => false };
const ROOT_GREP_REASON =
  "Recursive grep at the repository root also scans ignored dependencies and runtime logs. Use git grep for tracked files, rg, or a narrower directory.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringArg(args: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = args[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function formatCodexDeny(reason: string): string {
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason.slice(0, 3000),
    },
  });
}

function formatAntigravityDecision(
  decision: "allow" | "deny" | "force_ask",
  reason?: string,
): string {
  if (decision === "allow") return JSON.stringify({ decision: "allow" });
  return JSON.stringify({
    decision,
    reason: (reason ?? "Blocked by Damage Control").slice(0, 3000),
  });
}

function dedupeBlockReason(matches: RuleMatch[]): string {
  const unique = [...new Set(matches.filter(m => m.applicability === "confirmed" && m.action === "block").map(m => m.reason))];
  return unique.map(reason => `- ${reason}`).join("\n").slice(0, 3000);
}

function joinArgv(parts: string[], language: "bash" | "powershell"): string {
  return parts
    .map(part => {
      if (part.length > 0 && /^[A-Za-z0-9_./:=+-]+$/.test(part)) return part;
      if (language === "powershell") return `'${part.replaceAll("'", "''")}'`;
      return `'${part.replaceAll("'", "'\\''")}'`;
    })
    .join(" ");
}

function extractCommand(input: unknown, language: "bash" | "powershell"): string | undefined {
  if (typeof input === "string") return input.trim() ? input : undefined;
  if (Array.isArray(input) && input.length > 0 && input.every(item => typeof item === "string")) {
    const joined = joinArgv(input, language);
    return joined.trim() ? joined : undefined;
  }
  if (!isRecord(input)) return undefined;
  if (typeof input.command === "string") return input.command.trim() ? input.command : undefined;
  if (
    Array.isArray(input.command) &&
    input.command.length > 0 &&
    input.command.every(item => typeof item === "string")
  ) {
    const joined = joinArgv(input.command, language);
    return joined.trim() ? joined : undefined;
  }
  return undefined;
}

export function parseApplyPatch(patchText: string): ApplyPatchOp[] {
  if (typeof patchText !== "string" || !patchText.trim() || patchText.includes("\0")) {
    throw new Error("Invalid or empty apply_patch input");
  }
  const lines = patchText.replace(/\r\n?/g, "\n").split("\n");
  const ops: ApplyPatchOp[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("*** Add File: ")) {
      const target = line.slice("*** Add File: ".length).trim();
      if (!target) throw new Error("Blank path in apply_patch Add File header");
      let contentLength = 0;
      let j = i + 1;
      for (; j < lines.length && !lines[j].startsWith("*** "); j++) {
        if (lines[j].startsWith("+")) contentLength += lines[j].length - 1;
      }
      i = j - 1;
      ops.push({ operation: contentLength === 0 ? "truncate" : "write", path: target });
    } else if (line.startsWith("*** Update File: ")) {
      const target = line.slice("*** Update File: ".length).trim();
      if (!target) throw new Error("Blank path in apply_patch Update File header");
      ops.push({ operation: "write", path: target });
      const next = lines[i + 1];
      if (next !== undefined && next.startsWith("*** Move to: ")) {
        const destination = next.slice("*** Move to: ".length).trim();
        if (!destination) throw new Error("Blank path in apply_patch Move to header");
        ops.push({ operation: "delete", path: target });
        ops.push({ operation: "write", path: destination });
        i += 1;
      }
    } else if (line.startsWith("*** Delete File: ")) {
      const target = line.slice("*** Delete File: ".length).trim();
      if (!target) throw new Error("Blank path in apply_patch Delete File header");
      ops.push({ operation: "delete", path: target });
    }
  }
  if (ops.length === 0) {
    throw new Error("No file operations found in apply_patch input");
  }
  return ops;
}

export async function repositoryRoot(cwd: string): Promise<string | undefined> {
  for (let directory = resolve(cwd);;) {
    try {
      await access(resolve(directory, ".git"));
      return await realpath(directory);
    } catch (error) {
      if (
        !error ||
        typeof error !== "object" ||
        !("code" in error) ||
        !["ENOENT", "ENOTDIR"].includes(String(error.code))
      ) {
        throw error;
      }
    }
    const parent = dirname(directory);
    if (parent === directory) return undefined;
    directory = parent;
  }
}

export async function findRepoRootRecursiveGrep(analysis: Analysis): Promise<boolean> {
  for (const search of analysis.internal?.searches ?? []) {
    if (search.executable !== "grep") continue;
    const effect = analysis.effects.find(item => item.id === search.effectId);
    if (!effect || (effect.context.language !== "bash" && effect.context.language !== "powershell")) continue;
    const root = await repositoryRoot(effect.context.cwd);
    if (
      root &&
      effect.targets.some(target => target.resolution === "static" && samePlatformPath(target.path, root))
    ) {
      return true;
    }
  }
  return false;
}

function buildFacts(cwd: string, options: EvaluateOptions | undefined, remoteTarget = false): PathFacts {
  const platform = options?.platform ?? (process.platform === "win32" ? "win32" : "posix");
  const resolvedCwd = resolve(cwd);
  return {
    platform,
    home: options?.home ?? homedir(),
    cwd: resolvedCwd,
    profile: options?.profile ?? DEFAULT_PROFILE,
    repo: resolvedCwd,
    realpath: remoteTarget ? async target => target : (options?.realpath ?? nativeRealpath),
  };
}

async function getLoadedPolicy(options: EvaluateOptions | undefined) {
  return options?.loadedPolicy ?? (await loadPolicy(options?.profile ?? DEFAULT_PROFILE));
}

async function evaluateNormalizedRequest(
  tool: "bash" | "powershell" | "read" | "write" | "edit",
  callId: string,
  input: Record<string, unknown>,
  cwd: string,
  facts: PathFacts,
  loaded: Awaited<ReturnType<typeof loadPolicy>>,
) {
  const adapted = adapt(tool, callId, input, cwd);
  if (adapted.status !== "adapted") {
    throw new Error(adapted.status === "unsupported" ? adapted.reason : `Unsupported tool ${adapted.tool}`);
  }
  if (tool === "bash" || tool === "powershell") await requireGrammars();
  const { analysis } = await analyzeRequest(adapted.request, facts, CREATION_FACTS, loaded);
  const rootGrep = await findRepoRootRecursiveGrep(analysis);
  const evidence: Evidence = {
    callId: adapted.request.callId,
    operation: tool,
    operator: [],
    pendingCall: { tool, input: adapted.request.input, cwd: adapted.request.cwd },
    untrusted: {
      effects: analysis.effects,
      matches: analysis.matches,
      uncertainties: analysis.uncertainties,
    },
    omissions: [],
  };
  return { rootGrep, decision: decide(analysis, evidence) };
}

async function evaluatePathOperation(
  rawPath: string,
  operation: "write" | "delete",
  facts: PathFacts,
  loaded: Awaited<ReturnType<typeof loadPolicy>>,
  callId: string,
) {
  const canonical = await canonicalize(rawPath, facts);
  if (canonical.status !== "resolved") {
    throw new Error(`Cannot resolve target path: ${canonical.reason}`);
  }
  const matches = pathMatches(canonical.path, operation, loaded.policy.paths, facts, `${callId}:${operation}`);
  const analysis: Analysis = {
    effects: [],
    matches,
    uncertainties: [],
    health: { status: "ready" },
  };
  const evidence: Evidence = {
    callId,
    operation,
    operator: [],
    pendingCall: { tool: operation, input: { path: rawPath }, cwd: facts.cwd },
    untrusted: { effects: [], matches, uncertainties: [] },
    omissions: [],
  };
  return decide(analysis, evidence);
}

function extractApplyPatchText(input: unknown): string | undefined {
  if (typeof input === "string") return nonEmptyString(input);
  if (Array.isArray(input) && input.length >= 2 && input[0] === "apply_patch") {
    return nonEmptyString(input[1]);
  }
  if (!isRecord(input)) return undefined;
  const direct =
    nonEmptyString(input.input) ??
    nonEmptyString(input.patch) ??
    nonEmptyString(input.raw_input);
  if (direct) return direct;
  if (
    Array.isArray(input.command) &&
    input.command.length >= 2 &&
    input.command[0] === "apply_patch"
  ) {
    return nonEmptyString(input.command[1]);
  }
  return undefined;
}

export async function evaluateCodexHook(
  rawInput: string,
  options?: EvaluateOptions,
): Promise<string> {
  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawInput);
    if (!isRecord(parsed)) throw new Error("Hook input must be a JSON object");
    data = parsed;
  } catch (error) {
    return formatCodexDeny(`Invalid Damage Control hook input: ${error instanceof Error ? error.message : "parse error"}`);
  }

  try {
    const toolName = nonEmptyString(data.tool_name);
    if (!toolName) throw new Error("Missing tool_name in PreToolUse input");
    const cwd = nonEmptyString(data.cwd) ?? nonEmptyString(data.workspace_cwd);
    if (!cwd) throw new Error("Missing cwd in PreToolUse input");

    const isShell = CODEX_SHELL_TOOLS.has(toolName);
    const isPatch = toolName === "apply_patch";
    if (!isShell && !isPatch) return "";

    const loaded = await getLoadedPolicy(options);
    const remoteTarget = data.tool_target_is_remote === true;
    const facts = buildFacts(cwd, options, remoteTarget);
    const callId = nonEmptyString(data.tool_use_id) ?? "codex-hook";

    if (isShell) {
      const shellTool = facts.platform === "win32" ? "powershell" : "bash";
      const command = extractCommand(data.tool_input, shellTool);
      if (!command) throw new Error(`Missing command in Codex ${toolName} input`);
      const { rootGrep, decision } = await evaluateNormalizedRequest(
        shellTool,
        callId,
        { command },
        facts.cwd,
        facts,
        loaded,
      );
      if (rootGrep) return formatCodexDeny(ROOT_GREP_REASON);
      if (decision.outcome === "block") return formatCodexDeny(decision.reason);
      return "";
    }

    const patchText = extractApplyPatchText(data.tool_input);
    if (!patchText) throw new Error("Missing patch text in Codex apply_patch input");
    const ops = parseApplyPatch(patchText);
    const blocks: RuleMatch[] = [];
    for (const [index, op] of ops.entries()) {
      const canonical = await canonicalize(op.path, facts);
      if (canonical.status !== "resolved") {
        return formatCodexDeny(`Cannot resolve apply_patch target path: ${op.path} (${canonical.reason})`);
      }
      const effectId = `${callId}:patch:${index}`;
      const opsToCheck: Array<"write" | "truncate" | "delete"> =
        op.operation === "truncate" ? ["truncate", "write"] : [op.operation];
      for (const operation of opsToCheck) {
        blocks.push(...pathMatches(canonical.path, operation, loaded.policy.paths, facts, effectId));
      }
    }
    const reason = dedupeBlockReason(blocks);
    return reason ? formatCodexDeny(reason) : "";
  } catch (error) {
    return formatCodexDeny(`Damage Control failed closed: ${error instanceof Error ? error.message : "analysis failed"}`);
  }
}

function mapAntigravityResult(rootGrep: boolean, decision: ReturnType<typeof decide>): string {
  if (rootGrep) return formatAntigravityDecision("deny", ROOT_GREP_REASON);
  if (decision.outcome === "block") return formatAntigravityDecision("deny", decision.reason);
  if (decision.outcome === "user") {
    return formatAntigravityDecision(
      "force_ask",
      `Damage Control requires operator confirmation:\n${decision.reason}`,
    );
  }
  return formatAntigravityDecision("allow");
}

function extractAntigravityEdits(
  toolName: string,
  args: Record<string, unknown>,
): Array<{ oldText: string; newText: string }> | undefined {
  if (toolName === "edit_file" || toolName === "file_change" || toolName === "code_action") {
    if (Array.isArray(args.Edits)) {
      const edits: Array<{ oldText: string; newText: string }> = [];
      for (const item of args.Edits) {
        if (!isRecord(item) || typeof item.Target !== "string" || typeof item.Replacement !== "string") {
          return undefined;
        }
        edits.push({ oldText: item.Target, newText: item.Replacement });
      }
      return edits.length > 0 ? edits : undefined;
    }
    if (typeof args.Target === "string" && typeof args.Replacement === "string") {
      return [{ oldText: args.Target, newText: args.Replacement }];
    }
    if (typeof args.TargetContent === "string" && typeof args.ReplacementContent === "string") {
      return [{ oldText: args.TargetContent, newText: args.ReplacementContent }];
    }
    if (Array.isArray(args.ReplacementChunks)) {
      const edits: Array<{ oldText: string; newText: string }> = [];
      for (const chunk of args.ReplacementChunks) {
        if (
          !isRecord(chunk) ||
          typeof chunk.TargetContent !== "string" ||
          typeof chunk.ReplacementContent !== "string"
        ) {
          return undefined;
        }
        edits.push({ oldText: chunk.TargetContent, newText: chunk.ReplacementContent });
      }
      return edits.length > 0 ? edits : undefined;
    }
    return undefined;
  }
  if (toolName === "replace_file_content") {
    if (typeof args.TargetContent === "string" && typeof args.ReplacementContent === "string") {
      return [{ oldText: args.TargetContent, newText: args.ReplacementContent }];
    }
    return undefined;
  }
  if (toolName === "multi_replace_file_content") {
    if (!Array.isArray(args.ReplacementChunks)) return undefined;
    const edits: Array<{ oldText: string; newText: string }> = [];
    for (const chunk of args.ReplacementChunks) {
      if (
        !isRecord(chunk) ||
        typeof chunk.TargetContent !== "string" ||
        typeof chunk.ReplacementContent !== "string"
      ) {
        return undefined;
      }
      edits.push({ oldText: chunk.TargetContent, newText: chunk.ReplacementContent });
    }
    return edits.length > 0 ? edits : undefined;
  }
  return undefined;
}

export async function evaluateAntigravityHook(
  rawInput: string,
  options?: EvaluateOptions,
): Promise<string> {
  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawInput);
    if (!isRecord(parsed)) throw new Error("Hook input must be a JSON object");
    data = parsed;
  } catch (error) {
    return formatAntigravityDecision(
      "deny",
      `Invalid Damage Control hook input: ${error instanceof Error ? error.message : "parse error"}`,
    );
  }

  try {
    const toolCall = isRecord(data.toolCall) ? data.toolCall : undefined;
    const rawName = toolCall ? nonEmptyString(toolCall.name) : undefined;
    if (!toolCall || !rawName) throw new Error("Missing toolCall.name in PreToolUse input");
    const workspacePaths = Array.isArray(data.workspacePaths) ? data.workspacePaths : [];
    const firstWorkspace = workspacePaths.find((item): item is string => typeof item === "string" && Boolean(item.trim()));
    const cwd = nonEmptyString(data.cwd) ?? firstWorkspace;
    if (!cwd) throw new Error("Missing cwd in PreToolUse input");

    const toolName = rawName.toLowerCase();
    const args = isRecord(toolCall.args) ? toolCall.args : {};
    const callId = nonEmptyString(toolCall.id) ?? "antigravity-hook";
    const loaded = await getLoadedPolicy(options);

    if (toolName === "run_command" || toolName === "shell_exec") {
      const effectiveCwd = stringArg(args, "Cwd", "cwd") ?? cwd;
      const facts = buildFacts(effectiveCwd, options);
      const shellTool = facts.platform === "win32" ? "powershell" : "bash";
      const command = stringArg(args, "CommandLine", "command");
      if (!command) throw new Error(`Missing CommandLine in Antigravity ${rawName} input`);
      const { rootGrep, decision } = await evaluateNormalizedRequest(
        shellTool,
        callId,
        { command },
        facts.cwd,
        facts,
        loaded,
      );
      return mapAntigravityResult(rootGrep, decision);
    }

    const facts = buildFacts(cwd, options);

    if (toolName === "write_file" || toolName === "write_to_file") {
      const filePath = stringArg(args, "Path", "TargetFile", "AbsolutePath", "path");
      if (!filePath) throw new Error(`Missing target path in Antigravity ${rawName} input`);
      const content =
        typeof args.Content === "string"
          ? args.Content
          : typeof args.CodeContent === "string"
            ? args.CodeContent
            : typeof args.content === "string"
              ? args.content
              : "";
      if (args.Append === true && content.length === 0) {
        const decision = await evaluatePathOperation(filePath, "write", facts, loaded, callId);
        return mapAntigravityResult(false, decision);
      }
      const { rootGrep, decision } = await evaluateNormalizedRequest(
        "write",
        callId,
        { path: filePath, content },
        facts.cwd,
        facts,
        loaded,
      );
      return mapAntigravityResult(rootGrep, decision);
    }

    if (
      toolName === "edit_file" ||
      toolName === "replace_file_content" ||
      toolName === "multi_replace_file_content" ||
      toolName === "file_change" ||
      toolName === "code_action"
    ) {
      const filePath = stringArg(args, "Path", "TargetFile", "AbsolutePath", "path");
      if (!filePath) throw new Error(`Missing target path in Antigravity ${rawName} input`);
      const edits = extractAntigravityEdits(toolName, args);
      if (!edits) {
        const rawContent =
          typeof args.Content === "string"
            ? args.Content
            : typeof args.CodeContent === "string"
              ? args.CodeContent
              : typeof args.content === "string"
                ? args.content
                : undefined;
        if (rawContent !== undefined && args.Append !== true) {
          const { rootGrep, decision } = await evaluateNormalizedRequest(
            "write",
            callId,
            { path: filePath, content: rawContent },
            facts.cwd,
            facts,
            loaded,
          );
          return mapAntigravityResult(rootGrep, decision);
        }
        const decision = await evaluatePathOperation(filePath, "write", facts, loaded, callId);
        return mapAntigravityResult(false, decision);
      }
      try {
        const { rootGrep, decision } = await evaluateNormalizedRequest(
          "edit",
          callId,
          { path: filePath, edits },
          facts.cwd,
          facts,
          loaded,
        );
        return mapAntigravityResult(rootGrep, decision);
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (
          message.includes("Edit target cannot be resolved uniquely") ||
          message.includes("Overlapping edits require a rewrite")
        ) {
          const decision = await evaluatePathOperation(filePath, "write", facts, loaded, callId);
          return mapAntigravityResult(false, decision);
        }
        throw error;
      }
    }

    if (toolName === "read_file" || toolName === "view_file") {
      const filePath = stringArg(args, "Path", "AbsolutePath", "TargetFile", "path");
      if (!filePath) throw new Error(`Missing target path in Antigravity ${rawName} input`);
      const { rootGrep, decision } = await evaluateNormalizedRequest(
        "read",
        callId,
        { path: filePath },
        facts.cwd,
        facts,
        loaded,
      );
      return mapAntigravityResult(rootGrep, decision);
    }

    if (toolName === "delete_directory") {
      const targetPath = stringArg(args, "Path", "DirectoryPath", "AbsolutePath", "path");
      if (!targetPath) throw new Error(`Missing target path in Antigravity ${rawName} input`);
      const decision = await evaluatePathOperation(targetPath, "delete", facts, loaded, callId);
      return mapAntigravityResult(false, decision);
    }

    return formatAntigravityDecision("allow");
  } catch (error) {
    return formatAntigravityDecision(
      "deny",
      `Damage Control failed closed: ${error instanceof Error ? error.message : "analysis failed"}`,
    );
  }
}

export async function runExternalHook(
  harness: Harness,
  rawInput: string,
  options?: EvaluateOptions,
): Promise<string> {
  return harness === "codex"
    ? evaluateCodexHook(rawInput, options)
    : evaluateAntigravityHook(rawInput, options);
}
