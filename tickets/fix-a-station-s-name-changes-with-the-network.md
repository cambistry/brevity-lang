---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-a-station-s-name-changes-with-the-network
---
# Fix: a station's name changes with the network it's on

Problem: with no `git config kanban.station`, a station is named by `os.hostname()` without its
domain (`kanban/station.mjs`, `stationName`). On a Mac whose `HostName` isn't set, that is the
name the network hands it, which changes with the network: this MacBook claimed tickets as
`Christophers-MacBook-Pro-3` at 03:36, and as `christohersmbp3` (from `christohersmbp3.lan`) at
07:19. The board shows one machine as two stations (`pro3` and `chri`), and a claim made under
one name can't be touched or released under the other (`claim.mjs` refuses: "claimed by …, not
…").

    $ scutil --get LocalHostName   → Christophers-MacBook-Pro-3
    $ scutil --get HostName        → not set
    $ hostname                     → christohersmbp3.lan

Expect: a station's name stays the same across networks. On macOS, `scutil --get LocalHostName` is
the machine's own and doesn't change with the network; elsewhere the hostname as today.
`git config kanban.station` and `BREVITY_STATION` still come first. `npm run board:setup` could also
write `kanban.station` when it's unset, so a station's name is fixed once.

Also: the bv board's Station actor (`kanban/bv/system/station.mjs`) takes its name from the same
function, so it follows.

## Done

On `t/the-ticket-scripts-do-what-work-md-says`, commit 8c794685b.

- `kanban/station.mjs` `stationName`: `kanban.station`, then `BREVITY_STATION`, then on macOS
  `scutil --get LocalHostName` (its `''` or a failure falls through), then the hostname without its
  domain. The bv Station takes it from the same function.
- `kanban/setup.mjs`: with `kanban.station` unset, writes the name it found there.
- `kanban/README.md` says so.
- Tests: `kanban/__tests__/claims.test.js` "a station's name" (macOS on two networks, no
  LocalHostName, Linux, `BREVITY_STATION` first; no git config read); `kanban/__tests__/setup.test.js`,
  the name written when unset.

### Probed

| Case | Before | After |
|---|---|---|
| darwin, host `christohersmbp3.lan`, LocalHostName `Christophers-MacBook-Pro-3` | `christohersmbp3` | `Christophers-MacBook-Pro-3` |
| this Mac mini (`hostname` `Chriss-Mac-mini.local`, LocalHostName `Chriss-Mac-mini`) | `Chriss-Mac-mini` | `Chriss-Mac-mini` |

Board 358 passed.

A MacBook whose claims carry the network's name (`christohersmbp3`) reads as `Christophers-MacBook-Pro-3`
once this lands: release those claims first, or set `kanban.station` to the old name.
