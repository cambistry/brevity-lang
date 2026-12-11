---
created: 2026-12-10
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
