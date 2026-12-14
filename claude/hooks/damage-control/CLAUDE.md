# Claude Damage Control Hook

`claude/settings.json` registers `bun $HOME/.claude/hooks/damage-control/pi-adapter.ts`
as the Damage Control `PreToolUse` hook for Bash, Edit, and Write.

The adapter reads hook JSON from stdin and uses the Damage Control engine and
policy in `pi/profiles/default`. It emits no output to allow a call, or returns
a Claude permission decision to deny the call or ask for confirmation.

With Bun available and the default Pi profile dependencies installed, run this
from the repository root:

```sh
bun test claude/hooks/damage-control/pi-adapter.test.ts
```
