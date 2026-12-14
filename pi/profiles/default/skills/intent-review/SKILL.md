---
name: intent-review
description: Run a bounded fresh-context review against the original request to find completion blockers and unnecessary additions. Use only when the user explicitly requests an intent review or invokes this skill, including within a goal.
---

# Intent review

Only on explicit invocation. Compare one fixed checkout/base/diff (including task-relevant untracked paths) with the verbatim original request and decisions. Include `/goal` durable **User authority** when applicable. Label recovered summaries as summaries; do not substitute Git history for missing authority.

- One fresh `reviewer` per round with configured defaults and `code-review`; no council, nested reviewers, retained follow-up or polling. Give round 1 the authority, diff, paths and actual agreed-check results, not prior rationale or findings. Freeze owned paths while reviewing.
- Request stable IDs: B for blockers, R for unnecessary task-created additions, O for optional out-of-scope improvements. Require evidence and an advisory FINISH or FIX. Use existing Steward triage; no new approval gate. Fix demonstrated in-scope defects, remove unnecessary task-created work, and preserve unrelated changes.
- At most three rounds unless explicitly changed. Another round only when an accepted correction changes relevant behavior (including instruction behavior for a prompt task). Send the same brief, in-context dispositions and delta. No ledger file, duplicate launch or automatic retry.
- Stop when agreed checks and requested behavior are satisfied, or report concrete gaps. Unavailable or timed-out review is missing coverage, not approval. Under `/goal`, record acceptance or blockers with the existing controller. No extra commit, merge, push or deploy authority.
