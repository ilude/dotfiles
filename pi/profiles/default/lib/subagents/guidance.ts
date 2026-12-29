import type { AgentDefinition } from "./definitions.ts";
import type { PreparedPlanRun } from "../plan-run.ts";

export type DelegationAudience = "caller" | "coordinator" | "strategist" | "teamlead" | "council" | "leaf";

export interface DelegationContextOptions {
  audience: DelegationAudience;
  definitions: ReadonlyMap<string, AgentDefinition>;
  permitted?: readonly string[];
  backend?: "native" | "t3";
}

export const SUBAGENT_LAUNCH_DESCRIPTION = "Launch one defined subagent. Ordinary assignments close their process and pane on completion; use subagent_control message for a later follow-up in the saved conversation. Background results return automatically: continue independent work or return control without polling. Strategist launches are foreground. Other foreground launches require blockingReason explaining why no useful independent work remains and why automatic delivery after returning control is unsuitable; a downstream dependency alone is insufficient. Interrupting a foreground wait does not cancel the child.";

export const SUBAGENT_CONTROL_DESCRIPTION = "Control an owned subagent by subagentId, not native sessionId. message steers live work or reopens a closed saved conversation within this owning runtime, using its original role and permissions; the follow-up closes on completion. Use the ID for closed agents because names may be reused. Messages default to queued steering; immediate intentionally redirects active work. answer resolves a pending parent question. Message/answer return dispatch acceptance, not completion; results arrive automatically. finish retries settled resource cleanup; cancel stops owned work. Do not poll for completion.";

const STEWARD_GUIDANCE = `Consult \`subagent\` with \`agent: "steward"\` for post-implementation reviewer or validator findings when deciding if they justify more work. Send the requested outcome, delivered work, findings and proposed follow-up. Steward advises, not approves. No pre-implementation, plan, task decomposition or own-investigation referrals. Fix proven defects directly and reuse the assessment for the same finding.`;

const WRITING_GUIDANCE = `Reviewer and validator return read-only evidence, not files. Keep write ownership disjoint. Use writer for prose artifacts; retain synthesis unless delegated.`;

const MODEL_ROUTING_GUIDANCE = `## Subagent model routing

Use the family's newest stable release on the first eligible route. Honor explicit pins. Prefer Codex for GPT. Use Fable on request or justified complexity, not as an Opus fallback.`;

const OPUS_ROUTING_GUIDANCE = `Opus: personal = Antigravity > personal Claude (ccyl) > AWS Bedrock; work = Antigravity > AWS Bedrock > ccyl as a last resort. Use project context/Git identity; ask if unclear. Skip unsupported routes without dropping role permissions. No automatic replay. Pi \`opus\` uses AWS. Check \`claude_usage\` for ccyl's config directory; refresh after substantial use. Unknown quota is unavailable.`;

const GROK_ROUTING_GUIDANCE = `Grok: \`model: "grok-build"\` (X subscription); \`model: "grok"\` (US Bedrock) only on confirmed subscription exhaustion, not generic errors.`;

const CALLER_GUIDANCE = `## Delegation guidance

Consult \`subagent\` with \`agent: "strategist"\` for plan execution or authorized parallel/Team Lead work. Skip for explicit single-agent handoffs and standalone context-saving delegation (say why). Run a requested delegate in the background when the user is also discussing other work.

${STEWARD_GUIDANCE}

${WRITING_GUIDANCE}

At most one named plan task per worker; split larger tasks and run independent work concurrently after prerequisites.`;

const COORDINATOR_GUIDANCE = "Assign at most one named plan task per worker. Split larger outcomes, keep write ownership disjoint and make split/dependency corrections proposals, not plan changes.";

const STRATEGIST_GUIDANCE = `${COORDINATOR_GUIDANCE}

Use defaults unless evidence warrants an override. Luna fits a bounded result with settled interfaces; Sol fits coupled design or preservation; Astra low fits cross-system choices or repeated failures. Steward: Luna high/xhigh; Sol or Astra requires user approval. Astra above high is user-selected only.`;

const TEAMLEAD_GUIDANCE = `${WRITING_GUIDANCE}

${STEWARD_GUIDANCE} Use Luna high or xhigh for Steward.

Retry a bounded assignment once (Luna to Sol, or Sol to Astra) only when the worker could not solve it despite working tools and inputs. Report the evidence and escalation. Resolve or report crashes, timeouts, tool failures and missing prerequisites rather than escalating the model.`;

const COUNCIL_GUIDANCE = `## Council guidance

Run a council only when the user explicitly requested one.`;

function catalogEntries(definitions: ReadonlyMap<string, AgentDefinition>, permitted?: readonly string[]): string {
  const allowed = permitted ? new Set(permitted) : undefined;
  return [...definitions.values()]
    .filter((definition) => !allowed || allowed.has(definition.name))
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((definition) => `- ${definition.name}: ${definition.description} (model default: ${definition.model ?? "explicit model required"}; effort default: ${definition.effort ?? "low"})`)
    .join("\n");
}

export function delegationContext(options: DelegationContextOptions): string {
  if (options.audience === "leaf") return "";
  const entries = catalogEntries(options.definitions, options.permitted);
  const catalog = options.audience === "strategist"
    ? "## Recommendation options\nRecommend only among roles the caller may dispatch. Seeing this catalog grants you no dispatch authority."
    : options.audience === "teamlead"
      ? "## Permitted subagent roles\nOnly the listed roles may be commissioned."
      : "## Available agent roles\nCatalog visibility does not grant dispatch permission. Councils remain explicit-user-request only.";
  const guidance = options.audience === "strategist"
    ? STRATEGIST_GUIDANCE
    : options.audience === "teamlead"
      ? TEAMLEAD_GUIDANCE
      : options.audience === "coordinator"
        ? COORDINATOR_GUIDANCE
        : options.audience === "council"
          ? COUNCIL_GUIDANCE
          : CALLER_GUIDANCE;
  const routing = options.audience === "strategist" ? "" : `\n\n${MODEL_ROUTING_GUIDANCE}\n\n${GROK_ROUTING_GUIDANCE}`;
  const opusRouting = options.audience === "caller"
    ? `\n\n${OPUS_ROUTING_GUIDANCE}`
    : options.audience === "strategist" ? "" : '\n\nUse `model: "opus"` for Pi/AWS only; route external-client work through the orchestrator.';
  const text = `${guidance}${routing}${opusRouting}\n\n${catalog}\n${entries || "- none"}`;
  return options.backend === "t3" ? t3ToolReferences(text) : text;
}

/** Full role replacement for admitted closeout successors, not an ordinary leaf exception. */
export function composedIntegratorSuccessorPrompt(): string {
  return `Perform only manifest-authorized closeout under the plan-integration skill. Use closeout_successor_handoff for integration readiness, exact-origin handoff and cleanup. Retain the worktree at INTEGRATION READY until the orchestrator finishes separately authorized obligations, releases it, and exact retirement is observed. Do not stop panes yourself.

Use native operator input for consequential questions. Before retirement, a blocked merge or user choice preserves both panes and the worktree. No push, deployment, task-branch deletion, history rewrite, delegation or scope expansion.

Own the final report in the surviving pane and remain available. Use the /do-it outcome-first contract: \u{1F7E2} **COMPLETED**, \u{1F534} **NOT COMPLETE: MERGE BLOCKED**, \u{1F534} **NOT COMPLETE: USER INPUT REQUIRED**, or \u{1F7E1} **CLEANUP PENDING**. Put Reason and Action needed first when blocked or pending. Verify integration, metadata and worktree removal before COMPLETED. Cleanup failure after delivery is not rollback or orchestrator recreation; report retained paths separately from verified delivery. Include checks, archive/active-spec evidence, target/task commits and preservation state.`;
}

/** The caller validates receipt/cwd before admitting this conditional system section. */
export function preparedPlanRunContext(receipt: PreparedPlanRun): string {
  const coordinates: PreparedPlanRun = {
    version: receipt.version,
    specRelativePath: receipt.specRelativePath,
    specStub: receipt.specStub,
    taskWorktreePath: receipt.taskWorktreePath,
    taskBranch: receipt.taskBranch,
    originCheckoutPath: receipt.originCheckoutPath,
    originBranch: receipt.originBranch,
    startingTargetCommit: receipt.startingTargetCommit,
  };
  return `## Runtime-issued prepared plan-run context

${JSON.stringify(coordinates)}

Use the exact prepared task and origin coordinates; no second worktree or cwd-derived target. After the task commit, use closeout_successor launch only with merge authority. Confirm readiness, finish separately authorized obligations, then release the exact origin for graceful retirement. The successor owns operator questions, post-retirement cleanup and reporting; do not duplicate its report or mutate its target concurrently. With --no-merge retain the task worktree, skip mutating closeout and do not retire the orchestrator. Without prepared context use ordinary preparation and parent-owned closeout.`;
}

/** Translate tool references in composed prose, never the shared role authority/catalog. */
function t3ToolReferences(text: string): string {
  return text.replace(/\bsubagent_control\b/g, "t3_role_control")
    .replace(/\bsubagent_parent\b/g, "t3_role_parent")
    .replace(/`subagent`/g, "`t3_delegate_role`");
}

export function composedAgentPrompt(
  definition: AgentDefinition,
  definitions: ReadonlyMap<string, AgentDefinition>,
  parentDelegates?: readonly string[],
  backend: "native" | "t3" = "native",
): string {
  let context = "";
  if (definition.name === "strategist") {
    context = delegationContext({ audience: "strategist", definitions, permitted: parentDelegates });
  } else if (definition.name === "teamlead") {
    context = delegationContext({ audience: "teamlead", definitions, permitted: definition.delegates });
  } else if (definition.name === "council") {
    context = delegationContext({ audience: "council", definitions, permitted: definition.delegates });
  } else if (definition.delegates.length > 0) {
    context = delegationContext({ audience: "coordinator", definitions, permitted: definition.delegates });
  }
  const prompt = context ? `${definition.prompt}\n\n${context}` : definition.prompt;
  if (backend !== "t3") return prompt;
  const host = ["## T3 role execution", "A final reply ends your turn. T3 defers completion delivery while child work is live. Frozen tools and delegates also bind deferred discovery; they are not an OS sandbox."];
  if (definition.tools.includes("subagent_parent")) host.push("Use t3_role_parent question when the parent must act now. For a worker awaiting user-only approval, ask the parent to direct the user to the original prompt with the worker link. A reply cannot grant approval. A report only saves an outcome; it never wakes the parent. Include the outcome in the final reply.");
  if (definition.tools.includes("subagent")) host.push(T3_ROLE_OPERATIONS_GUIDANCE);
  return `${t3ToolReferences(prompt)}\n\n${host.join("\n\n")}`;
}

export const T3_ROLE_OPERATIONS_GUIDANCE = `Named roles use t3_delegate_role, never generic delegate_task or native subagent. Explicit settings override defaults, not frozen authority; do not substitute unavailable settings. Strategist is foreground. For other foreground launches, blockingReason must explain why neither independent work nor automatic delivery after return is useful; dependency alone is insufficient. Use background:true for automatic delivery. Interrupting a wait leaves the child live; follow T3's next instruction without polling, timers or watchers.

Use t3_role_control with launchId, child threadId or owned taskId. message continues or steers the child; later assignments get new task IDs. New reviews use a fresh dispatch, except a council rebuttal may reopen the same seats. questions/answer are for user input, not permissions. cancel stops owned work/descendants subject to mode ceilings. inspect/read retrieve evidence; wait is an explicitly justified terminal rejoin. Return exact T3 links, not inferred Pi session IDs.

Isolation is shared or a new T3 worktree only: no arbitrary cwd, existing worktree selector, shell checkout substitute, remote handoff or native fallback. Integrator needs shared isolation at the manifest target; no mutation with --no-merge. No Herdr pane controls or same-tab retirement in T3.`;
