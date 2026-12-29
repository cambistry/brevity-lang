---
created: 2026-12-16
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
