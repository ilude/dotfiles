---
description: Transform prompts using advanced prompting techniques
argument-hint: "[help|meta-prompting|recursive-review|deep-analyze|multi-perspective|deliberate-detail|reasoning-scaffold|temperature-simulation] <prompt>"
---

# Optimize a prompt

Parse `$ARGUMENTS` as optional technique names followed by the prompt. `help` lists the techniques without running them. If no technique is named, choose one that addresses the prompt's actual weakness.

- `meta-prompting`: clarify deliverable, constraints, and unknowns.
- `recursive-review`: draft, critique against the request, revise.
- `deep-analyze`: identify assumptions, evidence, and failure cases.
- `multi-perspective`: compare relevant stakeholder views before recommending.
- `deliberate-detail`: specify depth, audience, and examples.
- `reasoning-scaffold`: organize the task into ordered checks with an explicit result.
- `temperature-simulation`: request conservative and creative variants; do not claim to change runtime settings.

Return the technique and why it helps, then one ready-to-use prompt. Do not execute it unless asked.
