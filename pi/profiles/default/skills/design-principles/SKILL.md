---
name: design-principles
description: Answer "which one would you pick?" from the repo's own principles file (docs/principles.md). Use when choosing between approaches, deciding whether to add something, or when asked to write or refresh a repo's principles from its history.
---

# Design principles

A principle is a short tie-breaker that settles many future choices ("one obvious way to do each thing"), not a narrow rule ("don't touch the menu").

## Use
1. Read `docs/principles.md` in the repo. If it's missing, say so, decide with the Working preferences, and offer to bootstrap it.
2. Name the principle that decides the choice, in one line. If two conflict, the current instruction from the user wins, then the principle listed first.
3. If no principle covers it and the choice is consequential, ask. That answer is a correction: hand it to [empirical-research](../empirical-research/SKILL.md#correction-capture).

## Bootstrap or refresh (only when asked)
1. Evidence:
   - Commits: `git log -100 --stat` (read-only). Look for what keeps getting removed, simplified, reverted, consolidated or kept.
   - Sessions: [pi-log-analytics](../pi-log-analytics/SKILL.md) for corrections in this repo. Hermes history goes through [ask-agent](../ask-agent/SKILL.md) / [hermes](../hermes/SKILL.md).
   - Stored lessons: [agent-process](../agent-process/SKILL.md) records in Onclave (`feedback`, `knowledge`).
2. Write about 5 principles (7 at most). Each one needs 2+ independent commits or sessions as proof and one counterexample or limit if there is one.
3. Drop anything that is a one-off, task-specific, or already in the Working preferences. A repo convention (branch names, release steps) belongs in the repo's AGENTS.md, not here.
4. Hand the file over as a proposed change. Commit only per the git policy.

## Format (docs/principles.md)
```
## <n>. <principle, 3-8 words>
<one or two sentences: what it means for choices in this repo>
- Proof: <sha or session ref> <subject>; <sha> <subject>
- Limit: <counterexample or where it does not apply>
- Confirmed: <date> (held-out score if tested)
```

## Owned elsewhere (don't repeat here)
Wording and dedup: [prompting](../prompting/SKILL.md). Storing raw corrections: agent-process. Measuring success: [project-goals](../project-goals/SKILL.md). Testing whether the file predicts the user: empirical-research.
