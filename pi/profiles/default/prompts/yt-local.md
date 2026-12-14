---
description: Fetch YouTube transcript or metadata locally without Onclave
argument-hint: "<url-or-id> [transcript|metadata] [options]"
---

Local YouTube request: $ARGUMENTS

Run only the requested local operations. No Onclave upload, fallback or backfill.

```bash
cd ~/.dotfiles/tools/onclave-youtube && unset VIRTUAL_ENV && uv run fetch_transcript.py "{url_or_video_id}" {requested_transcript_flags}
cd ~/.dotfiles/tools/onclave-youtube && unset VIRTUAL_ENV && uv run fetch_metadata.py "{url_or_video_id}" {requested_metadata_flags}
```

Transcript flags include `--timed` and `--json`; optional proxy variables are `WEBSHARE_PROXY_USERNAME` and `WEBSHARE_PROXY_PASSWORD`. Metadata supports `--urls-only` and requires `YOUTUBE_API_KEY`. Prefer the persisted output under `~/.dotfiles/yt/<video_id>/` over long command output.
