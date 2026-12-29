# Principles (ilude/dotfiles)

Use these to answer "which one would you pick?" in this repo. Drafted 2026-12-28 from the last 100 commits (`de108969`..`07edc6d9`), read-only. Approved by Mike 2026-12-28.

## 1. Earn complexity with a real need
Add machinery only for a concrete failure or something Mike asked for. Remove it when that reason goes away.
- Proof: `da83f463` Remove disabled Damage Control analysis bookkeeping; `7e63cdf5` Remove retired browser approval flow; `8b6886a1` Remove unused Pi helpers and subagent polls; `858a4fa5` Trim T3 setup bad-input tests to one case per behavior
- Limit: real enforcement stays. `8930b3ca` added Codex/Antigravity PreToolUse hooks, and `df383cb4` then narrowed them to verified payloads.

## 2. One shared implementation, thin harness glue
Share behavior where it naturally lives. Keep each harness's own config where the harnesses really differ.
- Proof: `9e0f8940` unify global working preferences across harnesses; `df7e8f06` share /bro, /catchup, /summarize across Pi, Claude Code, Antigravity, Codex; `3435f9ae` share judge bounds, quota conversion, launch setup; `bf34770d` use the shared Onclave vault MCP in Pi
- Limit: separate harness instruction files survive consolidation (`44e81d58`; `.specs/harness-theater-cleanup/plan.md:55`).

## 3. Fit Mike's actual workflow
Prefer direct commands, native features and the authorization he already gave. Cut steps that only serve the agent.
- Proof: `f7ec1942` treat task instructions as approval; `7a634ce7` return handoffs directly in chat; `22c78cc1` use native Codex WebSocket recovery; `b609a170` add `just sync` for dotfiles and pinned submodules
- Limit: `d70897a7` restored private handoff before `7a634ce7` moved it to chat. Keep capabilities he still uses.

## 4. Handle real platform differences explicitly
Keep shared behavior portable, and add explicit exceptions where Windows, macOS, Debian or WSL really differ.
- Proof: `8844cc40` safe empty arrays under macOS bash 3.2; `3f5858be` installer on Debian 13; `18c362a4` WinGet binaries in bash shims; `fc6873d4` drop agent tooling from WSL setup
- Limit: `27e8fbc3` macOS checks run only on manual dispatch. Supporting a platform doesn't mean running every check on it automatically.

## 5. A migration isn't done until the old path is gone
When something is replaced, delete its old entrypoints, config, docs and generated state in the same piece of work.
- Proof: `d1e8de4e` Remove OpenCode configuration and setup; `318c7c9b` Finish removing Onclave messaging; `52ae0260` Remove unused scripts and Copilot runtime state; `ac5e9a25` stop tracking generated Chrome native host wrapper; `ee72373b` remove orphaned browser observations
- Limit: remove only after the replacement is confirmed working, and never remove something Mike still uses (`d70897a7`).
