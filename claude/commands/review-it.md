---
description: "Adversarial plan review - launches parallel expert reviewers to find risks, gaps, and ambiguities in a plan file"
argument-hint: <path to plan file>
---

# Adversarial plan review

Use the explicit plan path or ask for one. Read it and reject an empty stub. Include three independent perspectives: completeness, adversarial failure cases, and simpler alternatives. Add relevant domain reviewers for concrete risks; do not substitute lead roles for domain reviewers.

Announce the panel and launch one coordinator with the full plan scope and output path. The coordinator dispatches reviewers using the active client's routing, resolves disagreements, checks high-severity claims against the code, and separates defects from optional hardening. If nesting is unavailable, coordinate the independent reviews directly.

Write only `.specs/<plan-slug>/review-<next-number>/synthesis.md`. Use the plan's first directory under `.specs/` as the slug, or the plan stem/parent directory otherwise. Do not persist raw reports, rebuttals, or inventories. Return prioritized findings and the synthesis path. Do not edit the plan without authorization.
