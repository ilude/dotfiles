# Damage Control: adversarial review findings

Source-level review of the [policy audit and port contract](damage-control-port.md). These findings are design evidence, not live acceptance. See [setup and controls](damage-control-setup.md) for operator behavior.

## Consolidated findings

- **F1. Bind approval to the actual effect.** Keep user authorization separate from tool output, command text and filenames. Check current protected effects and clarify unresolved target/scope rather than approving an unknown operation.
- **F2. Normalize the whole invocation.** Account for all targets, aliases, supported nested shells and the native `powershell` event. An opaque effect or unrecognized adapter input is not evidence of a harmless call.
- **F3. Resolve the destination.** Resolve the deepest existing path ancestor before appending a missing suffix. Distinguish Docker daemon/context and resource identity, container removal, actions inside the container and effects on mounted data. Do not add a blanket prompt for unfamiliar Docker contexts.
- **F4. Evaluate disclosure within a call.** Established protected-source disclosure must not depend on a preceding read event. Use prior sequence evidence as context, not proof. Clearing an unrelated correlation does not skip remaining protections.
- **F5. Fail closed through loader failure.** Pi commits extension registrations only after the factory succeeds. A discovered bootstrap must catch dependency failures within the factory and preserve the blocker; check real parser/WASM availability. Preserve explicit operator recovery, not automatic bypass.
- **F6. Invalidate transient state together.** Bind pending review to the tool call and session/branch generation. Cancel stale review and reject late results; invalidate related sequence and disposable-resource evidence. Do not substitute a tool name for an input-shape check.
- **F7. Separate legitimate waits from repeated failures.** Bound status/wait handling without exempting all reads. Check actual user intent and one-review behavior; wiring tests are not a judgment-quality guarantee.
- **F8. Document the commit boundary.** The [default commit reviewer](../commands/commit/reviewer.ts) uses read and Bash, not a Git-only executor. Git hooks still run. The parent guard does not automatically inspect those effects.

## Operator decisions after review

1. **No approval reuse in the initial port.** `Allow once` is only for the pending execution; user intent cannot waive mandatory prompts. The [current runtime contract](damage-control-port.md#current-normal-policy-runtime-behavior) covers separately implemented script preapproval; [full send](goal.md#full-send) covers scoped goal preapproval.
2. **Preserve database blocks.** No disposable-test-database exception for actual prohibited operations.
3. **Ask when unsure, with visible origin.** The review decision distinguished cyan deterministic-policy asks from yellow review-needs-input prompts. Distinguish unclear effects from technical review failure. Ordinary blocks return a reason without a user prompt or run abort. Clarify missing target/scope rather than approving an unknown effect.
4. **Keep the commit exemption.** No Git-hook approval ceremony or silent narrowing of the existing child-shell/hook boundary.
