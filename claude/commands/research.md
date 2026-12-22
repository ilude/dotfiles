---
description: Deep-dive research agent for technical concepts with academic grounding and practical guidance
---

# Research

Parse `/research <topic> [--academic|--practical|--compare]`. Use the existing conversation for goal and familiarity; ask what is missing only if it changes the answer.

Search prior notes using `~/.claude/skills/research-archive/SKILL.md`. Gather sources in separate tracks where useful, weighting papers/standards, implementation examples, or competing approaches by the flag. Synthesize findings for the user's level; cite sources and distinguish supported claims from inference.

Present the answer first, then offer to save or update a note at the archive skill's applicable location. Do not save or publish without the user's choice.
