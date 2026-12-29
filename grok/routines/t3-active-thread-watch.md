# T3 active-thread watch

Configure from the owner's Grok conversation, not the inbound webhook. Use an
event_source with the verified `t3-home` personal Linux LXC (connector may
display as `T3 Home` or retain alias Onclave Personal Tailnet) and
`t3_thread_read`. Confirm its environment ID matches the privately saved paired
home ID before setup; do not use T3 5800X or a desktop as fallback. Register only
outbound runs launched by this skill for that conversation. Never enumerate the
inbox or include webhook callbacks. Keep the original requester, connector,
thread link, run ID, requested output and scratch ownership with the registration.

For each registration, pin source.args.threadId to the returned ID. Inspect the
live response before choosing JSON pointers. Project only thread ID, run ID,
status and input/approval state. Use single-record sources, diff the state
fields and emit thread.updated. Preserve existing registrations on update.
Dry-run before enabling. Recheck the run after registration to catch completion
during setup. If the source cannot be scoped or tested, return the link instead.

On a change, match the registration and run, not just the latest thread turn.
Ignore unrelated, running and already delivered states. Relay a question or
approval link once; do not answer it. For completion use t3_thread_wait with
the registered run ID, untilDelegatedWorkSettled and, for structured answers,
untilOutput. Deliver output or the failure, interruption or cancellation with
the original link to the requester. Do not forward private results to another
chat. Only after successful delivery retire the registration. Settle only
completed disposable scratch work. Disable the watch when no registrations remain.
