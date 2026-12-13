---
name: code-review
description: Review code changes for defects and relevant concerns, with evidence and priorities calibrated to the project's actual use. Use for reviews of working-tree changes, commits, branches, or pull requests, including adversarial review.
---

# Code review

Help the operator decide what matters in this project. Identifying a problem, judging its importance, and deciding to fix it are separate decisions. Review is read-only; findings do not authorize fixes or expanded requirements.

## Establish scope and context

Identify the requested target: staged or unstaged changes, all uncommitted changes including relevant untracked files, a commit, a branch comparison, or a pull request. Use the specified base; otherwise establish the appropriate comparison from repository evidence. Do not assume a branch name or include unrelated working-tree changes in a commit or branch review. Ask if the target remains materially ambiguous.

Use the request, applicable repository instructions, and surrounding code to understand:

- The intended behavior and constraints of this change.
- The project's purpose, users, deployment, exposure, and consequences of failure.
- Relevant existing practices and deliberately accepted limitations.

Gather only context that affects understanding the change or assessing a candidate finding. Do not turn a small review into a repository survey or a routine questionnaire. If missing context would change an important recommendation, ask or state the assumption explicitly. Do not silently assume enterprise scale, hostile tenants, public exposure, or sensitive customer data.

## Investigate and verify

When a change extends a shared policy or gate to new callers, check both what must be blocked and what must remain possible. Compare callers' purposes and relevant lifecycle states rather than assuming the same mechanism implies the same policy.

1. Read the diff and applicable guidance. Trace changed behavior through relevant callers, consumers, configuration, state transitions, and tests as needed. Include pre-existing code when the change makes a defect reachable or materially worse; keep unrelated discoveries separate from findings about this change.
2. Try to break the implementation under its intended conditions. Look for concrete triggering inputs, invalid assumptions, and relevant failure or concurrency paths, rather than merely confirming the happy path. This adversarial lens applies to correctness as well as security and is not a quota to find problems.
3. Try to disprove each candidate. Check reachability, caller guards, framework guarantees, intentional behavior, accepted limitations, and whether the issue already existed. A demonstrated code path can establish a defect without a past incident. Conversely, a missing best practice does not establish a defect.
4. Separate what the evidence establishes from what remains uncertain. A relevant, evidence-backed concern can be raised as a question even when unconfirmed. Drop disproven candidates and concerns that do not matter here; do not manufacture hypothetical issues just to populate the report.

For security concerns, explain the actual exposure, plausible actor or input, path to harm, and consequence in this workflow. Apply the same contextual judgment to reliability, performance, maintainability, and test concerns. Personal-use software can have serious defects, but it does not inherit a public service's requirements merely because those requirements exist elsewhere.

Use inspection and existing check results first. Run focused, non-mutating checks only when useful to resolve a concrete question and consistent with the requested scope. Do not add a mandatory build, lint, test, or benchmark phase. Never edit, autofix, stage, commit, or change services as part of the review.

## Report

Name the reviewed target and material assumptions. Deduplicate findings, rank them by practical importance, and give each a location, trigger, expected versus actual behavior, and evidence. Keep these judgments distinct:

- **Confidence:** confirmed, likely with a stated gap, or an open question with a concrete basis. Do not invent scores.
- **Impact:** how plausible the trigger is here and what it would cause. Certainty is not severity.
- **Recommendation:** fix before proceeding, defer, or discuss. Reserve blockers for consequential failures or unmet requirements, and explain why they block this change.

Suggest the smallest useful correction and note uncertainty that could alter the recommendation. Separate requirements from optional design choices; generic best practices, future scale, and reviewer preferences do not justify broader changes. Respect repository practice without dismissing evidenced defects. The operator or parent decides what to adopt.

Separate confirmed findings from questions. Label useful pre-existing concerns as outside the change. Skip praise, dismissed candidates, and speculative hardening. If there are no actionable findings, say so without claiming proof of correctness. State review limits and which checks actually ran. Stop without an automatic review/fix/review loop.
