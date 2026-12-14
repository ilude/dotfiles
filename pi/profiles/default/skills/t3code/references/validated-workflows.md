# T3 Code capability observations

Check installed CLI help and runtime behavior before relying on upstream main. The installed `app.asar` identifies `https://t3.codes` and the `pingdotgg/t3code` project.

## Established local integration

- T3 launches Pi RPC with `T3_PI_MCP_EXTENSION_PATH` and `T3_PI_RUNTIME_MODE`; inherited markers do not prove UI ownership. Do not expose endpoint/bearer configuration.
- RPC `get_available_models` and `get_state` report discovery and running selection. The saved Windows default used `instanceId: "pi"`, `model: "openai-codex/gpt-6.1-sol"`, `options: [{ id: "thinking", value: "high" }]`. This is the settings shape, not proof of an existing thread's selection. The synthetic `default` entry is labeled **Pi default**.
- Installed chat CSS caps comfortable, wide and full widths at `46rem`, `72rem` and `100%`. T3 forwards Pi notifications as system notices; ANSI escapes from `extensions/tps-tracker.ts` can render garbled.

## Thread control

`delegate_task` uses app-owned children. Keep task, child-thread and native Pi session IDs distinct; use completion notifications, not polling. For a thread ownership check, `t3_thread_read` exposes `relationshipToParent: "subagent"`. `t3_thread_send({ threadId, mode: "steer", message })` deliberately redirects the selected thread.

The desktop-owned shim and bare `t3 --version` can report different versions. From dotfiles, for an exact authorized idle test thread:

```powershell
$t3 = Join-Path $HOME '.t3/bin/t3.cmd'
& $t3 thread send $threadId '/reload-runtime' --wait --json
& $t3 thread send $threadId 'A bounded post-reload probe' --wait --json
```

A handled reload returns `status: "completed"`, `reply: null`, `error: null`; the probe returns the model reply. The [outside-agent docs](https://github.com/pingdotgg/t3code/blob/main/docs/user/outside-agents.md) describe `t3 thread start . "task"`, `show`, `list`, and queueing `send` to a busy thread.

## Exact-thread navigation and capture

```powershell
$helpers = './pi/profiles/default/skills/t3code/scripts'
# $link is the exact t3-thread://v2/environment/thread link returned by T3.
& "$helpers/open-thread.ps1" -Link $link
$shot = & "$helpers/capture-window.ps1"
$shot | ConvertTo-Json -Depth 4
# Inspect $shot.Path; dispatch alone does not prove navigation.
& "$helpers/capture-window.ps1" -ProcessId $shot.ProcessId -WindowHandle $shot.WindowHandle
```

The opener maps to `t3code://threads/<environment>/<escaped-thread-id>`, needs one matching running Windows desktop main process, and removes `ELECTRON_RUN_AS_NODE` only from the spawned protocol handler. It may activate T3 but never enters text or restores the previous route.

Capture uses `GetWindowRect` and DPI-aware `Graphics.CopyFromScreen` for the main window, without moving or resizing it. It returns a unique temp PNG, timestamp, window/process identity and bounds. Minimized, ambiguous or off-desktop targets are rejected. Overlapping windows can appear; browser previews are not Electron window evidence.

## Genuine reload and the end-to-end test

T3 forwards ordinary input through Pi RPC `prompt`; it has no separate native RPC `reload` operation. The default profile's `extensions/runtime-reload.ts` registers `/reload-runtime` (no args). It waits for idle and uses `await ctx.reload(); return;`. Settle active/retained native children first. Targets that never loaded the command need a fresh Pi runtime. Neither reload nor capture requires restarting the working orchestrator.

Use an isolated delegate. Record its baseline native session/PID/generation, edit the completion notice, then reload and run the bounded post-reload probe. Verify the metadata-only `runtime-reload` entries: old-generation `shutdown(reason: "reload")`, new-generation `start(reason: "reload")`, same PID and session. Marker counts can vary at startup and session replacement. Inspect the exact thread screenshot for **Pi resources reloaded in place.** and the new reply.

The original Windows run proved reload and a subsequent response but later showed **provider event stream closed unexpectedly**. A bounded repeat did not reproduce it; neither observation establishes long-lived provider stability or the cause of the exit.

Focused checks from `pi/profiles/default/`: `pnpm test runtime-reload.test.ts` and `pnpm run typecheck`.
