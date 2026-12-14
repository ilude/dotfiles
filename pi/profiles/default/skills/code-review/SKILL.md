---
name: code-review
description: Review code changes for defects and relevant concerns, with evidence and priorities calibrated to the project's actual use. Use for reviews of working-tree changes, commits, branches, or pull requests, including adversarial review.
---

# Code review

- Read-only: do not edit, autofix, stage, commit, or change services. Findings are proposals, not implementation authority. Do not add a required build, lint, test, benchmark, or review/fix/review cycle.
- Review the requested comparison, including relevant untracked files only when they are in scope. Do not import unrelated working-tree changes or assume production scale or exposure.
- Tie findings to the actual workflow and effect. Separate confidence, impact and recommendation; reserve blockers for consequential failures or unmet requirements. Label useful pre-existing issues outside the change. For security findings, show actual exposure, actor or input, path to harm, and consequence.
- Return checks actually run and material limits. The operator or parent decides what to adopt.
