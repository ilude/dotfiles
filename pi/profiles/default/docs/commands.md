# Profile commands

`extensions/commands.ts` runs the explicit registry in `commands/index.ts`: `/bro` is prompt-backed and `/commit` calls its private runner directly. Other direct runtime commands live in focused extensions. Native Pi prompt templates live under `prompts/`. Everything belongs to this profile; no project command directories are scanned. Legacy is unchanged.

Default uses Pi's native `openai` provider for the ChatGPT subscription. Start `pi`
(or bare `pi` in the configured interactive shell), then use `/login` and select
OpenAI's ChatGPT subscription sign-in. Credentials belong to that active profile;
login in legacy does not authenticate default. `/refresh-models openai` uses Pi's
native catalog. Pi can also use a separately configured `openai-codex` route for GPT models without switching clients.

- `/branch [title]`: creates an independent child from the current session leaf and opens it in a new terminal tab; the parent keeps its own session ID and file. Both sessions persist a visible native `session-branch` record containing the parent/child IDs and paths, exact branch-point entry ID and timestamp, and role. The raw records remain excluded from model context. Before each child turn, a stable `session_branch` prompt section identifies its parent and branch point from persisted metadata, including after reload/resume or compaction. It explains that inherited monitoring and reminders remain the parent's responsibility unless the user asks to continue them in the child. Scheduling for the child's own work remains available; no tool gate or history deletion is introduced.
- `/bro`: sends the plain-language restatement prompt, without additional tools.
- `/catchup [focus]`: replaces `/summarize`. The [shared skill](../skills/catchup/SKILL.md) checks the request against current evidence, highlights changes since the last briefing, and ends with whether work remains, why, and what to do next. It reports pending automation without starting or changing it.
- `/clear`: starts a new session, matching `/new`, and reloads profile resources when the footer shows `[reload]`.
- `/commit [push]`: directly runs the [private commit workflow](commit.md), without a main-agent tool or prompt. F10 commits; F9 commits and pushes. Ordinary conversational commit/push requests use Git through Bash.
- `exit` or `/exit`: gracefully quits Pi; Pi prints its built-in resume hint on shutdown.
- `/effort [level]`: shows or sets thinking effort. Levels: `off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`.
- `/new-instance [title]` (alias: `/pi [title]`, also supports `--resume`): opens a new Pi instance for the current Pi profile in a new terminal tab. `/new-instance --resume <session-uuid> [title]` resumes that active-profile session in its saved cwd. The `session_launch` tool provides the same fresh-or-resume behavior.
- `/new-terminal [title]`: opens a plain shell in this cwd in a new terminal tab.
- `/plans`: opens an interactive list of direct-child `.specs/*/plan.md` files, including each plan's later creation or modification date. Use `↑`/`↓` to navigate, `Enter` for details, `o` for VS Code, `d` to launch `/do-it` in a focused Herdr Pi tab, `a` to archive an eligible completed plan, and `Esc`/`q` to close. Plan execution has no non-Herdr terminal fallback. Archive requires completed status, a completion date, no unchecked tasks, confirmation, and a free destination.
- `/sol [low|medium|high|xhigh]`, `/astra [...]`, `/terra [...]`, `/luna [...]`, `/fable [...]`, and `/opus [...]` resolve their named model family through the same deterministic ladder used by subagents: GPT families try configured `openai`, then `cliproxy-codex`, then `openai-codex`, then Bedrock Mantle and native Bedrock. The newest version in the first matching route wins, with baseline token cost breaking same-version ties. Fable uses the native `openai` then Bedrock ladder; Opus uses Bedrock only (Mantle, then native). These commands optionally set effort, and their effort arguments autocomplete.
- `/handoff [next-session focus]`: returns a copyable Markdown brief for a fresh agent in chat, without writing a file or changing sessions.
- `/init [focus]` and `/war-report [extra instructions]`: profile prompt-template commands. Their full prompts remain model-visible but the transcript shows only the exact command invocation and its localized start date and time.
- `/yt <request>`: the prompt-template command wrapper activates the four registered Onclave vault tools before submitting the workflow prompt, without model-side discovery. Activation is additive and lasts through settlement for asynchronous completion callbacks. Native deferred exposure keeps them inactive in a new session until native search or command activation selects them. `/yt` does not poll, reply to callbacks, fall back to local fetching, or start repository research for bare ingestion. `/yt-local` and other templates do not activate vault tools.

Every profile-owned extension command, plus commands from adapters explicitly integrated by the profile such as Onclave, registers through `lib/profile-command.ts`. Its exact `/name` and raw arguments are printed in the same padded, shaded presentation as ordinary user input, then the wrapper yields once so the TUI can paint before dispatching the handler. The wrapper does not serialize commands or add completion feedback; each handler retains its own concurrency behavior and closeout UX. Pi built-ins and independently loaded third-party extension commands are outside this wrapper. Prompt-backed commands add their prompt to model context without filling the screen and use the current conversation/model. Their dispatch errors are visible and model-readable. `/commit` instead waits for the main turn's idle boundary and calls its private runner; results and failures are shown and also added to model context for the next turn, without starting a model turn. Shortcuts wait for the same boundary. Syntax/import failures that prevent an extension from loading remain Pi loader errors.

The command registry registers no model-facing tools and does not alter the active tool set. `/commit` captures its push choice from the command arguments and presents progress, ignore questions, errors, and results directly. Escape or session shutdown cancels waiting/running work; cleanup removes temporary status and input listeners. The existing ignore dialog shows the repository-relative candidate, reason, and proposed `.gitignore` rule. Answering resumes the same private task, with its active-work timer paused during the question. This command does not restrict ordinary shell permissions or introduce a slash-only authorization requirement for conversational Git requests.

## Asking another agent

Ask Pi to send a task to Hermes, Grok Bot or the home T3 server. The [ask-agent skill](../skills/ask-agent/SKILL.md) says who fits which job and runs `scripts/ask-agent.py`, which prints the answer.

## Subagent model selection

Use `agent` for a role from the current profile or trusted project catalog (for example `reviewer`), not a model name or seat title. Role lookups ignore case and surrounding whitespace. An unknown role reports available names without guessing a replacement or widening a coordinator's permissions.

Use a bare family such as `model: "sol"` for the newest release on the first available route, a bare GPT ID such as `gpt-6.2-sol` for that exact release, or omit `model` for the role default. Launches check fresh, provider-scoped chat availability rather than cached authentication flags. Before selecting an advertised `openai`, `cliproxy-codex`, or `openai-codex` route, Pi resolves that provider's request credentials. The proxy route is opt-in: configure `cliproxy-codex` in the local `models.json` with `api: "openai-responses"` and a client API key. The proxy, not each workstation, holds and renews the Codex login. This route is for inference; it does not replace the direct Codex quota login. A rejected grant does not pin the child to an unusable route; selection continues through the existing ladder. Native launches, coordinator delegates and T3 named roles share the GPT provider order above. A bare exact ID can match its namespaced AWS equivalent, but not another version or variant.

See [subagent model routing](subagents.md#subagent-model-routing) for the shared policy and host limits. `opus` selects AWS inside Pi; subscription clients are separate. Direct Anthropic access still requires an explicit provider override.

- **Grok:** Use `grok-build` for the latest configured Grok Build release through CLIProxyAPI. Bare `grok` selects native US Bedrock; `cliproxy-grok/grok-4.7` pins the subscription release.
- **Codex through CLIProxyAPI:** Use `cliproxy-codex/gpt-6.3-astra`, `cliproxy-codex/gpt-6.2-sol`, or `cliproxy-codex/gpt-6-luna` when the proxy account matters and `PI_CLIPROXY_CODEX_KEY` is configured. Otherwise use the existing GPT family order.

## Add a command

Prompt-backed profile commands use the registry below. Direct runtime commands, such as `/clear`, `/exit`, `/effort`, and terminal launchers, can instead define their own handler in `extensions/` when they need Pi command context methods; all profile-owned handlers register through `registerProfileCommand`. `/clear` checks the same reload monitor used by the footer and calls the runtime reload flow in the replacement session when the monitor has marked reload as needed. Native Pi prompt templates can be added as `prompts/<name>.md` with frontmatter.

1. Add `commands/<name>/prompt.md` containing plain Markdown instructions (no frontmatter or template syntax required).
2. Add `{ name, description }` to `commands/index.ts`.
3. Optionally provide an `arguments(args)` function returning extra prompt text (throw for invalid usage) and `completions`. Direct runtime workflows call their reusable functions from the dispatcher or a focused extension rather than adding a model-facing tool.
4. Run `/reload` to register new code. Prompts are read at invocation; the footer watches the commands directory for changes.

Commands without an argument handler accept no arguments. This deliberately uses a small TS registry instead of dynamic module discovery, another metadata format, or a plugin manager.

`/commit` delegates review and Git mutations to an isolated in-memory agent through the reusable command runner. The runner retains its existing model selection, fixed assignment, instructions, read/shell tools, and ignore-file UI, not the parent conversation. Only progress, questions, errors, and the final result are exposed. The main model is not asked to execute or present this workflow. General named-agent dispatch, arbitrary context transfer, command chains, parallel execution, and background job management remain unimplemented.
