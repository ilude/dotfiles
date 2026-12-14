---
name: prompting
description: Create, review, or optimize agent instructions, including role/system prompts, tool guidance, AGENTS.md, skills, and prompt templates. Use for prompt composition, duplication, clarity, and context efficiency.
---

# Prompting

- Keep operator preferences, exact boundaries and non-obvious facts at their narrowest useful scope. Remove generic advice; existing text and role-local rules are not evidence of global operator policy.
- Do not add workflow gates, tool restrictions or runtime mechanisms during an instruction cleanup.
- For Pi call composition use [instruction-composition](../pi-extension/references/instruction-composition.md); use [agent-process](../agent-process/SKILL.md) for operator feedback and [skill-creation](../skill-creation/SKILL.md) for packaging.
- Source size, assembled context and provider payload are different. Claim cache impact only from reported provider usage.
