---
description: Fetch a YouTube transcript and metadata locally without upload
argument-hint: <url-or-id> [--json] [--timed] [--urls-only]
---

Run from `~/.dotfiles/tools/onclave-youtube`. Parse `$ARGUMENTS` into one URL or 11-character ID and separate flags; quote the URL or ID, not the whole argument string.

- Transcript: `uv run fetch_transcript.py "<url-or-id>"` with requested `--timed` and/or `--json`.
- Metadata when requested or needed: `uv run fetch_metadata.py "<url-or-id>"`; pass `--urls-only` for description URLs only.

Both scripts load `~/.dotfiles/.env` without replacing existing variables. Transcript uses optional `WEBSHARE_PROXY_USERNAME` and `WEBSHARE_PROXY_PASSWORD`; metadata needs `YOUTUBE_API_KEY`.

Read saved output in ignored `~/.dotfiles/yt/<video_id>/` for summaries and description links. Do not upload or ingest into Onclave.
