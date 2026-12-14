# Notification sound hook

Claude [settings](../../settings.json) run [notification-sound.py](notification-sound.py) on `PermissionRequest` for permission or question prompts, not after an `idle_prompt` delay.

| Platform | Playback | Default sound |
| --- | --- | --- |
| macOS | `afplay` | `/System/Library/Sounds/Hero.aiff` |
| Linux | `paplay`, then `aplay` | `/usr/share/sounds/freedesktop/stereo/complete.oga` |
| Windows/WSL | PowerShell `Media.SoundPlayer` | `C:\Windows\Media\chimes.wav` / `/mnt/c/Windows/Media/chimes.wav` |

WSL tries Linux players first and translates `/mnt/<drive>/...` paths for `powershell.exe` (preferred) or `pwsh.exe`. If no player launches, it emits a terminal bell. Playback is asynchronous; the hook exits successfully even if audio fails.

```bash
export NOTIFY_SOUND="/path/to/your/sound.wav"
export NOTIFY_ENABLED=false
export CLAUDE_DISABLE_HOOKS=notify
NOTIFY_ENABLED=false claude
python ~/.claude/hooks/notify/notification-sound.py
```

Test with disable flags unset. For missing WSL sound, check `which powershell.exe` and `ls /mnt/c/Windows/Media/chimes.wav`; on Linux use `which paplay` / `which aplay`. To check the macOS default directly: `afplay /System/Library/Sounds/Hero.aiff`.
