---
name: empirical-research
description: Answer "should we even build this?" for a new ask or idea by checking it against docs/principles.md and docs/goals.md, building a tiny measured version, and saying yes with proof or no with why. Also routes user corrections into the right file and runs the hide-5-decisions check that decides when the agent may decide alone.
---

# Empirical research

## New ask or idea
1. **Fits a principle?** Check [design-principles](../design-principles/SKILL.md). If it conflicts, name the principle.
2. **Moves the numbers?** Check [project-goals](../project-goals/SKILL.md). Say which goal and by how much you expect it to move, or "none".
3. **Tiny version, measured.** Build the smallest thing that tests it, in a task worktree ([git-workflow](../git-workflow/SKILL.md)) or a disposable VM for heavy work. Run the goal's measure before and after.
4. **Answer.** Either "yes, here's the proof" (the measurement) or "no, here's why" (the principle, or the number that didn't move). Then either clean up the experiment (worktree, branch, VM, temp files) or keep it if the answer was yes and the task includes landing it.
5. **Feed back.** Whatever you learned goes through Correction capture below.

If the user already decided to build it, skip steps 1-3 and just build it. This skill is for open questions, not a gate on requests.

## Correction capture
When the user corrects, rejects or redirects you:
1. Record it with [agent-process](../agent-process/SKILL.md) (it owns storage and diagnosis). Don't keep a second log.
2. Classify and route it:

| Kind | Goes to |
|---|---|
| Standing preference that holds everywhere | Proposed Working preferences change (all 4 copies together) |
| Repeated correction (2+ independent sessions) about how to choose | Repo `docs/principles.md`, or a skill if it's about a procedure |
| What "good enough" means, or a new measure | Repo `docs/goals.md` |
| Repo convention (branches, release, ticket text) | Repo AGENTS.md |
| Task-specific instruction or one-off exception | Nowhere. It applies to this task only. |
| Tool failure | [tool-call-analysis](../tool-call-analysis/SKILL.md), fix the tool |
| Agent judgment or execution failure where a rule already exists | No new text. Record it as an adherence miss. |
| Agent correctly stopped for missing authority | Nowhere. Keep it as a counterexample. |

3. Write the change as a proposal. Shared files (Working preferences, skills) need the user's approval. Repo docs follow the repo's git policy. Frequency alone doesn't make a global rule.

## Hide-5-decisions check (getting the user out of the loop)
1. Collect past decisions for one decision type (for example UI picks or cleanup scope) from [pi-log-analytics](../pi-log-analytics/SKILL.md), Hermes (via [ask-agent](../ask-agent/SKILL.md)) and T3 history. Split them by session: some for writing the files, at least 5 held back.
2. Freeze the files. Give a fresh agent (new T3 thread or [ask-agent](../ask-agent/SKILL.md)) only the files and each held-back situation, without the answer.
3. Score its picks against what the user chose, with the current files as the baseline on the same items. Show the user where it got them wrong, then fix the files, not the test. Use fresh items for the next round.
4. If it makes the same picks (5/5, and no miss on a "should have stopped" case), propose that the agent decide that type of choice without asking. This only covers choices inside work the user already authorized. It never adds authority to commit, push, deploy, delete or spend.
