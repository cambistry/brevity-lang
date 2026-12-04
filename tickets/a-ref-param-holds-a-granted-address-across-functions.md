---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/5679b4696629ab4356c83326be83d5323436cd53
---
# A ref param should hold its grant's address, so any function can take one

Follow-up to `ref-params-hold-an-address` (`73c53e5b`), from review. What landed grants an
actor's entry only to a local function, by rewriting the call site; this is the rest of that
ticket's Want: a `*T` / `&T` param holds an address.

## Today

`src/entry_grants.js` handles `put!(*c[k])` and `get(&c[k])` by copying the local function at
each call site, renaming its param to `x__key`, and rewriting `x` to `c[x__key]` and `x <- v` to
`c[x__key] <- v`. So:

- **Only a function declared in the same body takes a grant;** anything else is "an entry is
  granted to a function declared in this body". An actor's method (`@put!`), a file-level
  function and a function from another file can't.
- **Nothing passes as an address.** Each call site adds another copy of the function.
- **Passing a grant on** (the callee calling `g(*x)`) and **recursion with a grant** aren't
  handled by the rewrite (not run; likely broken).
- Tests (`__tests__/operators/actor_entries.test.js`): two runtime cases, both local functions,
  and the two sigil errors.

## Want

A `*T` / `&T` param holds the granted address. Each read of it sends `$get` there, `x <- v` sends
`$set` and waits for its ack (as `c[k] <- v` does); `sub x` stays refused. `f(*c[k])` and
`f(&c[k])` pass `c:[k]` to any function: local, the actor's own, file-level, or in another file
(where the param's address crosses the wire like any address). A grant passes on (`g(*x)` in the
callee, `g(&x)` from a `*` param too) and survives recursion. The copy-per-call-site lowering
goes.

An own cell granted (`f(*n)`) keeps its decided behaviour: handled at once in the owner's turn
(rule 2 of `notes/cells-as-actors-ordering-2026-11-11.md`); whether it becomes an address too is
for this ticket to settle with the user if the two forms can't share one path. Ordering stays
T2 until T3 (`notes/granted-entries-2026-12-01.md`).

Context: the user is still weighing `&` against a zero-arity closure (`get({ c[k] })`) for live
reads. Raise it before building the `&` half if that's still open.

Done when a grant to a method, a file-level function and a function in another file, a grant
passed on, and a recursive one each read and write the entry on js, erlang and rust.

## Decision (2026-12-01, the user)

Keep `&` for live reads (`get(&c[k])`), as `notes/granted-entries-2026-12-01.md` decides; no
zero-arity closure. Both halves are built here.
- A ref param crosses the wire as the granted address, tagged with its ref type: `ty: [["*Text"]]`
  / `[["&Text"]]`, and a doc's signature says `x *Text`. The receiver checks the tag as for any
  typed arg. The larger question, ref params in service documents, is
  `design-ref-params-in-service-documents`.
- What the caller grants of its own: an actor cell goes as its address (`:~count`), by the same
  path as an entry. A local ref (`n *Integer = 0`) still goes to a local lambda, in place; to any
  other function it's a compile error. Giving a local an address is
  `a-local-ref-granted-beyond-its-body-gets-an-address`.
