---
created: 2026-12-10
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-claim-tests-name-their-stations-whatever-the-checkout-configures
---
# The claim tests name their stations whatever the checkout configures

`kanban/__tests__/claim.test.js` names its stations (`alpha`, `beta`) through `BREVITY_STATION`.
`stationName` (kanban/station.mjs) takes `git config kanban.station` first, and `claim.mjs`
reads it in the repo it runs from. In a checkout with `kanban.station` set (its documented first
choice), every station in the tests is that name: 14 of the claim tests fail. Found landing
`build-board-in-rust-and-profile-for-speed`, which it blocks.

Want: the tests' stations their own whatever the checkout's config holds, with station naming
unchanged. Git's environment config (`GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_0`, `GIT_CONFIG_VALUE_0`)
outranks a repo's local config.

## Done

`kanban/__tests__/claim.test.js` names each station through git's environment config
(`GIT_CONFIG_COUNT`/`_KEY_0`/`_VALUE_0`) beside `BREVITY_STATION`, for its runs and its race hook.
Station naming (`kanban/station.mjs`) is unchanged. Test-only.

### Probed

| `kanban.station` set in the checkout | main | branch |
|---|---|---|
| `claim.test.js` | 14 of 38 fail (every station the config's name) | 38 pass |

Not probed: a checkout without `kanban.station` (none here). Unchanged: the other board tests, which name stations by passing `cwd` or the env to
`stationName` directly (`land.test.js`, `claims.test.js`) and passed with it set.
