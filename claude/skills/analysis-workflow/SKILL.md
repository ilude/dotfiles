---
name: analysis-workflow
description: Apply the operator's ordered solution selection rules when choosing an implementation, including routine edits.
---

# Solution selection

After understanding the cause and callers, use the first sufficient option in order: no change, existing code, standard library, native platform feature, installed dependency, a clear one-line change, then the minimum custom code.

Do not use this ordering to remove requested behavior, trust-boundary validation, security, accessibility, data-loss safeguards, required error handling, physical calibration, or runnable checks for non-trivial logic.
