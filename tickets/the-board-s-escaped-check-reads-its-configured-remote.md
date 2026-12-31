---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-board-s-escaped-check-reads-its-configured-remote
---
# Fix: the board's escaped check should read its configured remote

Follow-up of `board-should-take-a-file-path-and-run-multiple-instances`.

Problem: a board syncs with the remote its `<board>/.config.yml` names (`remote: hub`), and
`current!` fetches into `refs/remotes/<remote>/…`, but `@escaped!` (`kanban/bv/model/sync.bv`) still
reads `origin`:

```brevity
there Integer = code!(["rev-parse", "--verify", "-q", "refs/remotes/origin/t/#{slug}"])
theirs = out!(["show", "refs/remotes/origin/main:kanban/landed"])
```

With `remote: hub`, a ticket whose branch is only on `hub`, or that `hub`'s `main` has landed, is
not seen as escaped, so a rename can reach it. Harmless while every board syncs with `origin`.

## Work

Expect:
- Both refs in `@escaped!` read `#{remote}`.
- The sync status "origin's kept, this edit in git stash …" (`sync.bv`, `integrate!`) names the
  remote.
- Test (`kanban/bv/__tests__/sync.test.js`): with `remote: hub`, a rename refused for a ticket
  with a `t/<slug>` branch on `hub` only, and for one in `hub`'s `main:kanban/landed`.

## Done

On `t/the-board-reads-and-shows-what-is-there`, commit 14a1eedac.

- `@escaped!` (`kanban/bv/model/sync.bv`) reads `refs/remotes/#{remote}/t/<slug>` and
  `refs/remotes/#{remote}/main:kanban/landed`; the stash status reads "#{remote}'s kept, …". Its
  comment says "its remote".
- Test (`kanban/bv/__tests__/sync.test.js`): with `remote: hub`, `eta`'s branch and `theta`'s
  landing set under `hub` alone, after the poll's own fetch of `hub`, read as "a branch" and
  "landed"; its cleanup in a `finally`, so a failure doesn't take the tests after it down too.
- `kanban/board.mjs` (the fallback) keeps "origin's kept": no new behaviour there.

### Probed

| What | Result |
|---|---|
| bv sync tests without the `sync.bv` change | the new test fails (`theta` reads ""), the rest pass |
| with it, three runs | 16 passed each |

Not tested: the stash status with `remote: hub` (with `origin` it reads as before, and its test
holds).
