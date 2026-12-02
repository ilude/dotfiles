---
created: 2026-12-02
status: completed
completed: 2026-12-02
---

# Banburist: publish one original item each morning

## Goal and boundary

Run a 14-day personal Onboard pilot, including weekends. Aim to publish one original reported story, material follow-up, or short sourced brief each morning. The operator explicitly authorized direct automatic publication on the existing private personal desk, overriding the earlier proposed approval queue. An editorial pass or access failure is recorded but counts as a missed morning. Do not repackage the Home feed. The completed [manual reporting pilot](../banburist-story-creation/plan.md) stays closed.

- Use the existing restricted Hermes conversation with 12 public searches/opens per run and a 40-minute bound. Search listings are leads, not verification. Try one alternate public source when it can resolve a blocked central claim; leave budget to pivot to a genuinely verified short brief. Keep local drafts, private feedback and review notes out of the model context unless directly relevant, and out of Git and published pages.
- Leave the private newsroom index, existing story permalinks and X fallback links, Tech Twitchy Home feed, ordinary newsroom reads without a second login, the unrelated Onboard lanes and jobs, and work Onboard unchanged.
- No new service, general crawler, paid feature, separate administration dashboard, outbound notifications, public audience expansion, or new site credentials for Hermes. The model never gets a write/publish tool. A fixed operator-owned launcher publishes the validated story to the existing private desk. New incidents can get a new slug; material follow-ups use the same slug.

## Settled decisions

- `👍` / `👎` and an optional note provide editorial feedback, not approval or rejection of publication. Notes stay private. No queue or review gate stands between a validated draft and the private site. Reads stay as they are; protect writes using existing operator auth and CSRF.
- Use a small read-only X snapshot or manually supplied topic labels and public links, with no automatic authenticated refresh. The operator named `https://x.com/i/history` and `https://x.com/i/history/likes`; neither account view was verified yet. Do not assume history is Bookmarks, browse an unverified profile, or ingest raw history. If the verified existing Brave session is available, read a bounded recent sample and retain only curated topic hints/public links, never account state or private posts. Do not block publication if X is unavailable. Interest hints affect topic priority, not sourcing.
- Default to local morning on the workstation's time zone, after verifying the actual scheduling contract.

## Fresh-context handoff

- Product: `C:/Projects/Personal/onboard-curation-banburist`, branch `banburist-reporting`, app revision `d0018a7` live after the separate rename. Recheck before changes. Read app `AGENTS.md`, `EDITORIAL.md`, `README.md`, `curation/web.py`, `curation/newsroom.py`, `curation/banburist.py`, and `ops/banburist-research.py`. Existing private operator Basic Auth and CSRF patterns are in `web.py`; public-within-ingress newsroom reads are GET/HEAD-only on the existing endpoints. The frozen historical brief should not be retroactively edited to describe this trial.
- Site: `C:/Users/Mike/homelab-config` owns Rearden rollout (`deploy/onboard-curation/README.md`, `compose.yml`). Hermes owns scheduling; its existing gateway is running, `cron create` exposes `--repeat`, `--script`, `--no-agent`, and `--deliver local`, and no Banburist job was found on 2026-12-02. Scheduler host is UTC, workstation was EST. Verify finite-run and due-time semantics before creating the job. Existing script-only refresh already has a trusted SSH path; do not change it or use unrestricted `ask_hermes` for the new task.
- Read-only [council review](t3-thread://v2/27e22280-a123-4e9a-ba10-3a1b8e009194/thread:delegated-task:command%3Amcp%3A2737da14-245e-414d-8180-c12e056cd374%3Adelegate-task%3A6de32d832d9070f60f7d605279cd5534b01a7792dae1e0c8da6204a5ceb2b8d5) endorsed all seven mornings, operator-authenticated feedback, and a concise recent-incident list. Its pre-authorization publication-gate recommendation was superseded by the user's direct-publishing decision. An unsuccessful run is a miss, not a filed item.

## Tasks

Consult Strategist when the plan is ready and before execution. Preserve unrelated changes and keep site secrets in their current owner.

- [x] **T1: Daily reporting and trusted publication.** Extend the bounded runner with the daily brief, optional topic hints, and small recent-incident/follow-up input. Reuse the loader and have the trusted launcher atomically stage validated original JSON; preserve dates and slugs on material follow-ups. Do not stage a pass, blocked result, repeated incident, or invalid candidate. Validate both a fixture and one real run.
- [x] **T2: In-article feedback.** Add thumbs and an optional short note to the existing private article page. Store feedback separately from copy and only surface the relevant editorial direction to future runs. Keep ordinary article GETs free of a second challenge, protect writes with existing operator auth/CSRF, and test that any feedback leaves published bytes unchanged.
- [x] **T3: Limited site rollout.** Install the tested app revision and one finite script-only Hermes morning job with local delivery. Verify the first real publication/permalink and feedback path, schedule and end condition, private access, and existing feeds/routes. Report the launch separately from the eventual 14-day outcome. Do not deploy unrelated changes.

## Rollout and stopping point

- First launch article: [Clairic-flash on a 16 GB Mac](https://onboard.ilude.com/curation/newsroom/clairic-flash-mlx-receipt-test), published after the direct-publication authorization. Verified HTTPS 200, X fallback, and feedback form. This manual launch item does not count as a scheduled morning.
- App `f41f655` is running on Rearden; app branch `banburist-reporting` and site doc `7e81aad` were pushed to private Forgejo. The unique release preserved source modes and imported under the actual runtime UID before deployment. `uv run --frozen pytest -q`: 69 passed. Real HTTPS checks confirmed ordinary story reads do not challenge, unauthenticated feedback POST and operator routes are 401, the Home watch's public feed path is still 404, and the live app health check succeeded. The cross-host Hermes dry run returned a grounded candidate and passed live Curation validation without writing it.
- Hermes job `ce1e564c35a1`, `0 13 * * *` UTC, script-only `banburist/ops/banburist-daily.sh`, local delivery and repeat 14. Verified first due 2026-12-03 13:00 UTC (08:00 EST) and counter 0/14. Hermes counts attempted runs whether successful or failed and removes the job after 14. Existing jobs and personal and work dashboard layouts were not changed.
- X hints file support is deployed, but no private X data was used. Brave profile discovery matched exactly `Mike`; the tool could not establish the DevTools connection to that profile. Do not retry ambiguously or authorize a browser restart on the operator's behalf. The pilot continues without X hints; manually supplied labels remain an option.

The implementation is launched; scheduled outcome evidence is pending. Verify the first scheduled publication independently, then count original published mornings, misses and material operator notes over the finite trial. Do not invent a success rate or leave the scheduler running beyond the trial without approval.
