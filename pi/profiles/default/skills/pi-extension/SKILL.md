---
name: pi-extension
description: Implement or review Pi extensions, tools, hooks, commands, session lifecycle, UI, subprocesses, and extension-owned prompt context or caching.
---

# Pi extension development

- The installed Pi docs/examples own the API. `getAgentDir()` (overridden by `PI_CODING_AGENT_DIR`) identifies the active profile, not cwd.
- Bedrock tools require an object input root without top-level `anyOf`, `oneOf`, or `allOf`. Keep `tests/tool-schemas.test.ts` covering startup, reload and deferred tools.
- Native search finds deferred tools, not direct tools. Codemode calls still pass hooks and role authority; a script failure does not undo completed external effects. Pair typed `outputSchema` with screened `structuredContent`; codemode does not validate output against schema.
- UI render callbacks must use already-computed state. Render interface-only commands via `appendEntry()`; for prompt commands render the exact invocation and localized start time but send the expanded prompt to the model.
- Use [host adapters](references/host-adapters.md), [tool presentation](references/tool-presentation.md), or [subprocess/path boundaries](references/subprocesses-and-paths.md) when changing those surfaces. For instruction edits load [prompting](../prompting/SKILL.md); for call reconstruction use [instruction composition](references/instruction-composition.md).
- Keep unchanged system sections and tool definitions byte-stable. Replace stale extension-owned state without discarding conversation history; tool availability on restore takes precedence over cache reuse.
- From the default profile run `node scripts/native-composition-smoke.mjs` for the installed native search/QuickJS smoke. It uses offline nested fixtures, not a live provider. Use the self-contained Pi package bundle when a test requires a resource loader.
