---
created: 2026-12-24
status: in-progress
completed: null
---

# Adopt evaluated routing across eligible recurring Hermes jobs

## Goal and scope

Apply the existing personal-model worker to every eligible recurring Hermes job, with parallel work where independent. Private personal data is eligible. Never send work data to free providers, including as eval input, tool results, and model fallback context. Do not infer provenance from a workstation or model judgment. Keep mixed/unresolved input on its existing route unless a personal subset can be proven. Do not change outbound recipients, alert/stop semantics or action authority. Leave deterministic jobs model-free and preserve paused jobs.

## Fresh-context handoff

- Clean deployment checkout: `.tmp/personal-model-routing-site` (private `homelab-config`), initially fast-forwarded to `7ae0e4a`. Do not use the dirty home site checkout. Read site and dotfiles `AGENTS.md`.
- Existing model worker: `deploy/t3/personal-models/`, installed on `t3-home`, with signed-out OpenCode and pinned OpenRouter candidates, independent fixture scoring, quota-aware subscription fallback, and hourly eval timer. Hermes existing `t3-home` SSH access and `personal-python-releases` no-agent watch are live. No general free provider setting in Hermes or work runtimes.
- Hermes scheduler metadata: 20 entries, 19 enabled; 10 active agent jobs, 9 active no-agent jobs and one disabled no-agent predecessor. Job script existence alone is not evidence that an agent job has stopped using a model. Audit every active no-agent script for embedded inference.

## Decisions and implementation contract

- Prefer deterministic filtering over an extra model call. Extend the shared worker only for concrete task families found in the audit. Qualify new semantic tasks independently on synthetic fixtures; do not reuse public release eval scores as proof for another task or add a generic raw prompt interface. Keep effects, verification and generic tools outside the free-model call.
- Keep schedules, job IDs, delivery, filters, dedupe state and existing agent fallback. On auth, fetch, provenance, classification, or qualification failure, preserve existing behavior rather than sending a wider input or silently dropping an alert. Validate with fixtures or a shadow path before touching outbound operations.

## Execution guidance

Read-only audits run in parallel with disjoint scope. Parent reconciles the matrix and owns live changes, BWS and final acceptance. Use the normal site publication and Hermes operator paths, and do not execute live irreversible job actions just to test.

## Tasks

- [x] **T1: Audit the full scheduler.** Map all entries to existing execution mode, sources, Work exclusion, alert/action contract and route. Return evidence without mailbox, feed or log contents.
- [ ] **T2: Implement all eligible independent changes.** Preserve dedupe and fallbacks. Reuse the existing provider and quota engine; use least new code that fulfills the audited job contract.
- [ ] **T3: Test, review, publish and apply.** Verify preflight, independence of task qualification, no-work negative cases and preserved schedules/delivery. Verify migrated jobs without sending false or duplicate alerts; report all unchanged jobs and blockers.

## Live scheduler inventory and dispositions

All active agent records use private Telegram. All other delivery is as listed. No scheduler entries were changed during audit.

| Job (ID) | Existing source/action contract | Disposition |
| --- | --- | --- |
| Trash unused alias mail (`f3a6e807b722`) | Catch-all routing, protected and active aliases, Spanish-language classification, strict scoped Trash and verified opt-outs | Deployed a read-only no-work gate (`7014988`) for the recent scan and exact-list branches. It requires explicit empty Gmail responses for both; the live connector found recent mail and preserved the existing agent. Recipient/Spanish classification and all actions stay on the original route |
| Archive fulfilled order confirmations (`9c8c81f534c1`) | Inbox plus purchase and fulfillment history; exact-order and all-item matching; individually remove INBOX | Keep current route until a bounded personal order/fulfillment extractor is proven |
| Rotary Tool Open-Box (`61ce9b65d848`) | Public Walmart offers; exact kit and separate item match, live condition and availability, Butler eligibility, notify once and stop | Scoped public lead stage deployed (`e1864b7`); qualify independently. Reuses canonical public offer evidence with no duplicate Browserbase reads. Original agent still handles alternate listings, Butler verification, and delivery |
| Ratchet Open-Box (`445dd9b1f4c9`) | Same source and effects, with exact 1/4-inch configuration and model 80417 | Independent public lead stage deployed (`e1864b7`); original verifier retains exact model/configuration and Butler eligibility |
| Audible Black Library (`5c12933c495e`) | Official public sale plus authenticated marketing emails; verify dates, titles, discount and eligibility; alert-only | Public-only lead deployed (`51f8e77`) with six fixtures and a fixed anonymous US sales source. Account/member-only access and forwarded mail stay on the original route. No model route has qualified yet |
| COSCON 2027 (`fcaa1926a01d`) | Official Warhorn and organizer; posted schedule/actionable signup or timing; prior-alert check, one alert and stop | Independent public lead stage deployed (`e1864b7`), including the official Atom feed. Signup/date and other uncertain evidence stay with the original verifier |
| HomelabFest speaker proposals (`5357a74f130b`) | Official/organizer-linked CFP, open window and topic fit; one alert, end/stop rules | Independent public lead stage deployed (`e1864b7`). The official CFP evidence is still unresolved; personal talk framing and original verification stay with Hermes |
| HomelabFest creator schedule (`ba8f16a4690f`) | Official timed appearances for both named targets, not roster; one alert, end/stop rules | Independent public lead stage deployed (`e1864b7`). Roster does not prove a timed appearance; original agent checks both creators and retains the action |
| Dot Gmail events (`9936a4c4a041`) | Gmail History cursor and pending ledger for four policies; archive MAC.BID, MSCL alerts, Red Lobster decisions, estate relevance/action alerts | MAC.BID preflight deployed model-free (`8a8daee`); other rules retain the agent. Food and estate have narrower candidate rules but not yet validated isolated replacements; MSCL requires inquiry/thread exclusion and potential work relevance |
| Concerts near Butler (`1e6a8304b7e3`) | Live Spotify follows, public artist/venue/promoter pages, optional concert emails; stable artist/venue/date alert keys | Independent lead stage for the two official priority artists deployed (`e1864b7`). Missing year or date evidence, broader Spotify/Gmail search, date novelty and nearby driving radius remain with the original agent |
| Onboard Curation (`65c42ab3cfeb`) | No-agent/local; Curation refresh/rerank plus no-tool Hermes auxiliary summarization of up to three public Cafe Hayek articles; exact revision apply | Worker and wrapper deployed (`978eccd`); awaiting independent live qualification and a pending article. Unmatched rows use original auxiliary inference |
| Pi analytics headroom (`76ba86ecd252`) | No-agent/Telegram; Node headroom monitor over existing service and thresholds | Deterministic; unchanged |
| T3 nightly (`abdb30021b84`) | No-agent/local; former shell and build controller | Deterministic. Paused independently during the Forgejo Actions release cutover; not changed by router work |
| Hermes lean backup (`457f3f878a00`) | No-agent/local; Python and SSH backup | Deterministic; unchanged |
| X bookmarks/likes API (`bda1f1417ecb`) | Disabled no-agent/local predecessor; API collection/export | Leave disabled |
| X bookmarks/likes Brave (`f430c0c58448`) | No-agent/local; deterministic authenticated two-list collection. Then auxiliary model reviews public GitHub star README batches for Banburist; cursor advances after review and any accepted delivery | X collector unchanged. GitHub review shim deployed (`6a0e958`), digest-bound to the exact batch and limited to explicitly enrolled independent public repos. The original classifier handles mixed/unmatched/unqualified batches. Independent live qualification pending |
| Hatchery private mirror (`3c6a4e0e6f6f`) | No-agent/Telegram; Git mirror script | Deterministic; unchanged |
| Onclave Firecrawl quota (`86070ebdb1c0`) | No-agent/local; Python quota refresh API | Deterministic; unchanged |
| Hatchery release review (`c83886a1c76f`) | No-agent/Telegram; parsed release candidates, state and reporting in Python | Deterministic; unchanged |
| Python releases (`c838aec757fa`) | No-agent/local; enrolled public release worker | Already routed |

## Recurring job inventory for handback (original rollout snapshot)

Grok Bot's native `ListRoutines` reported zero scheduled jobs, zero paused recurring jobs, and one enabled webhook-only routine, `T3 requests`. The webhook is not a recurring job. No Grok routine was modified or run manually to inspect it.

The initial Hermes audit found 19 enabled and one paused. The final December 24 live read found 18 enabled and two paused after the independent T3 release cutover (10 agent and eight no-agent enabled; both paused jobs are no-agent). Times below are scheduler UTC; Dot preflight clocks can further restrict agent wakes by the original local time, cadence, or end date. The schedule was not changed by router work.

| Hermes job | Trigger | State |
| --- | --- | --- |
| Trash unused alias mail | Daily 18:05:33 | Enabled |
| Archive fulfilled order confirmations | Daily 18:05:44 | Enabled |
| Rotary Tool Open-Box Watch | Daily 13:00:06 and 19:00:06 | Enabled |
| Ratchet Open-Box Watch | Daily 13:01:39 and 19:01:39 | Enabled |
| Audible Black Library deals | Daily 14:00 and 15:00, with Eastern preflight | Enabled |
| Check COSCON 2027 game signups | Thursdays 15:00 and 16:00, with Eastern preflight | Enabled |
| Check HomelabFest speaker proposals | Thursdays 15:00 and 16:00, with Eastern preflight | Enabled |
| Check HomelabFest creator schedule | Thursdays 15:00 and 16:00, with date and Eastern preflight | Enabled |
| Dot Gmail event routines | Hourly at :15 | Enabled |
| Concerts near Butler | Tuesdays 14:00 and 15:00, with Eastern preflight | Enabled |
| Onboard Curation | Every 4 hours | Enabled |
| Pi analytics headroom daily | Daily 14:35 | Enabled |
| T3 Code fork nightly pilot | Every 15 minutes when enabled | Paused (release cutover) |
| Hermes lean backup | Sundays 08:00 | Enabled |
| X bookmarks and likes watch | Daily 13:30 when enabled | Paused |
| X bookmarks and likes watch (Brave) | Daily 13:30 | Enabled |
| Hatchery private GitHub mirror | Every 15 minutes | Enabled |
| Onclave Firecrawl quota refresh | Every 3 minutes | Enabled |
| Hatchery release review | Daily 14:40 | Enabled |
| personal-python-releases | Every 6 hours | Enabled |

After handback, the operator removed COSCON, both HomelabFest watches, and the paused X API predecessor. Deleted only the four scheduler records, preserving output history. Removed the three public keys from active T3 qualification and verified the four remaining watch keys. Hermes now has 16 records: 15 enabled and the T3 nightly pilot paused. The X Brave job remains enabled. At operator direction, switched Firecrawl quota refresh from every three minutes to daily at 08:07 UTC. Request-time quota handling and backoff are unchanged. Verified the next scheduled run without issuing an extra quota request.

## Validation and stopping point

- Verified 20 live records. MAC.BID preflight and Onboard rollout published and deployed without touching scheduler records. The installed entrypoint tests used synthetic data and did not mutate Gmail, send Telegram, or write to Onboard. Production T3 CLI rejected caller input and preserved qualified Python routes. Live reverse SSH collection reached Onboard and found no outstanding articles. All 14 worker tests passed, including independent quality, corrected direction scoring, bounded partial result, and no arbitrary payload, plus ShellCheck and focused fallback checks.
- The original worker timer first fired automatically on December 24 at 21:00:31 UTC and wrote successful `last_sync` two seconds later. Onboard qualification is pending: the unchanged rolling 45-call cap starts freeing up December 25 at 20:28 UTC. No real article summary has gone through the new route yet.
- Event evidence: the local `deploy/hermes-personal-models/public-event-evidence.py` collector passed fixture checks and rejected a caller URL. A read-only live run found no usable static Warhorn agenda, no organizer-linked CFP page, and no official timed creator program. Browserbase rendered fetch and Firecrawl both returned HTTP 402 for the Warhorn agenda. The collector marks each gap unresolved and cannot suppress an agent run. A subsequent Trawl render returned Warhorn's explicit no-games state and linked `/schedule.atom`; the exact public Atom feed independently returned a valid event-specific feed with zero entries. That resolves the blank schedule, not whether an official signup date was posted. Add the feed as bounded evidence; still retain original checks on source uncertainty. Published and deployed the bounded optional lead path for these and three other public watches at `e1864b7`. Reverse SSH collectors and live payload compatibility passed; the installed worker returned null for all six not-yet-qualified tasks even with the original worker lock held. Existing preflight and native scheduler checks passed, and only additive lead instructions were added. No real alert was triggered. Each future no-route, negative, or incomplete lead retains the original agent checks.
- Walmart: both fixed collectors returned live public offer tables and targeted-search results without running the gate or sending anything. Rotary had one candidate and ratchet had none in the bounded search. Neither confirmed Butler fulfillment; absence from the bounded search does not prove absence from Walmart. Preserve the original local verification and alert/stop semantics.
- Order confirmation and catch-all provenance: Gmail label and result-count checks found recent inbox candidates under broad Orders, but no recent candidates in the unambiguously narrower Apple/iTunes label paths and no recent labels proving work/personal coverage. Label absence does not prove personal use, and the order task requires all-item tracking across messages. Keep the original routes pending a positive source boundary; no message body was read for this check.
- Marketing evidence: synthetic filters are local-only. Gmail metadata reads returned `multipart/alternative` for both brands. The actual senders observed were `noreply@t.audible.com` and `email@marketing.redlobster.com`. Both sample groups had the same non-Gmail signed recipient; direct delivery to the selected Gmail address is not proven, so the exact recipient's personal binding must be confirmed before enabling these email inputs. The independent public Audible stage does not require that mail binding. The connector exposed raw headers (multiple authentication results on a Red Lobster sample), not a dedicated authenticated assertion, and no DKIM verifier is installed. All six sampled candidates also carried forwarding headers. The local adapter verified signed multipart handling against synthetic signatures only. Keep original mail routes until exact personal alias binding and actual whole-body DKIM verification are established; no body or personal metadata was sent to a free model.
- GitHub star review: confirmed deployed source revision and empty next batch without running the collector job or advancing its cursor. Published and deployed the fixed collector, revision-bound fallback shim and independently evaluated worker command (`6a0e958`). The deployed command rejected extra inputs, its unqualified route returned null through the real Hermes reply launcher, and existing Python evidence was unchanged. Tested the installed X/review call sequence with stubs only. Actual GitHub classification and an ordinary scheduled run still need validation. Keep unapproved or mixed batches on the original Hermes auxiliary classifier. Scope initial enrollment to verified independent public repos, not the star account or whole GitHub visibility class.
- Dot Gmail's first normal run after the MAC.BID deploy succeeded at December 24 21:15 UTC and recorded `wakeAgent=false`; the output reports no archive action, so this confirms the script and gate, not a live archive. Verify the scheduled Onboard and GitHub runs without forcing actions. The six public verifier handoffs are enrolled and await their own qualification; live positives were not simulated by triggering alerts. The public portion of Audible is active as a distinct additional lane (`51f8e77`), verified against the live anonymous sales page and prepared evidence. The member promo redirect was not followed. The installed worker returned null while unqualified with prior evidence and rolling caps unchanged; live routed output remains pending. The separate alias empty gate (`7014988`) passed installed synthetic no-work validation and correctly fell back on the current live mailbox without modifying it.
- December 25 00:14 UTC acceptance: Onboard's ordinary run completed successfully with refresh/rerank output; no summary apply or fallback marker was present and the T3 worker recorded no production inference in the run window. Idle input versus unlogged original fallback was not established by metadata. Dot Gmail's December 24 20:15-23:15 UTC runs all completed silently with `wakeAgent=false`; no archive outcome was recorded. The rolling eval ledger was still 45/45, and Onboard's latest sync had made zero eval calls.
