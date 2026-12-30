---
created: 2026-12-18
blocked: design
---
# Fix: a local ref cell holding a lambda, written, calls the first lambda

Found reviewing `a-cell-typed-as-a-function-s-signature-isn-t-called` (2026-12-18); on `main`
(e3078268) and that branch alike, js, erlang and rust.

Problem:

```brevity
@localRef = (n Integer) -> {
  k *() -> (Integer) = () -> 1
  k <- () -> n + 2
  return k()
}
```

`localRef(4)` replies `1` on every target; expect `6`. The call seems taken for a local
function's (a name bound to a lambda written in place), so the write is passed over. A file's
cell of the same type, written and called, replies the written lambda's value on every target.

## Expect

- A call through a local ref cell calls the lambda it holds: `6`, with a runtime test on every
  target; also written twice, and written in a lambda the handler calls.

## Blocked

**Question (addressing, yours):** what address does a lambda written to a cell have, when one
function writes the cell more than once?

The cause: `src/codegen/send_scopes.js` names a lambda for the binding whose value it is, so in
`localRef` the cell's first value `() -> 1` and the written `() -> n + 2` are both `#<:localRef:k>`;
each target's table maps that one address to the first lambda's arm, and the call runs it.
`notes/lambda-address-2026-11-30.md` decides "a lambda written to a cell `c` in `g`: `#<:g:c>`", and
`__tests__/marshal/capture.test.js` holds it (`#<:useDouble.:transform>`). Under that rule two
writes of one cell in one function share an address, so the "written twice" expected above can't be
met.

- **A.** Number a lambda written to a cell, as any anonymous lambda in `g` is: `#<:g:@0>`, `#<:g:@1>`.
  All that's expected is met; the note's row and the two capture tests change.
- **B.** Keep `#<:g:c>` for a write, and number only a local cell's first value (the note has no
  row for it; at the actor's level a cell's first value is numbered, `#<:@0>`). The ticket's own
  case (one write) is met; a second write in the same function still collides.
- **C.** Keep `#<:g:c>`, and make the address mean "the lambda the cell holds now" (each target
  resolving it through the cell). All that's expected is met with the note unchanged, but it's a
  runtime indirection on every target.

Leaning A: it's the note's general rule for an anonymous lambda; a cell's name in the address
was only ever unique while a function wrote the cell once.

**Done so far** (WIP 56a1db03 on `t/…`): A, in `send_scopes.js` (a `RefDecl`'s and a
`SetStatement`'s lambda numbered); rust's write of a lambda to a cell stores what it captures, as a
cell's first value does (`rustLambdaWireRef`, src/codegen/rust/statements.js), which A needed: the
written lambda's arm read `n` uncaptured. Test in `__tests__/functions/overload_values.test.js`
("a local cell holds the lambda written last"): green on js, erlang, rust, browser. Full js: the two
capture tests above fail, as A predicts.

**Next:** on A, update the note's row and the capture tests' addresses, probe a file cell written
twice in one handler, ready. On B or C, rework `send_scopes.js` from there.

## Rechecked (2026-12-29, `main` 6e6837d42)

`main` refuses it on every target, by an internal error: "a function value with no row in the arm table
(:localRef:k)"; written twice, the same. It no longer calls the first lambda. The question above, what
address a written lambda has, is still open, so it's kept out of its group's merged tickets for them not to
wait on it. The branch's option A stands as the leaning.
