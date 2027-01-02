---
created: 2027-01-01
branch: t/fix-a-destructured-op-called-in-a-lambda-errors-on-rust
---
# Fix: an op destructured from its use, called in a lambda, errors on rust

Found probing `fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply`; `main` has it too.

Problem:

```brevity
use :fi = "/s"
@mLam = (n Integer) -> {
  w = () -> fi(n)
  return w()
}
```

with `/s`'s document `{ public: { fi: [{ args: ['Integer'], re: ['Integer'], writes: false }] } }`, sent
`mLam: 4` and given `{ re: 5, ty: 'Integer' }` for its send, replies `ex: { mLam: 'error' }` on rust.
js, the browser and erlang reply `re: 5, ty: 'Integer'`, as rust does for the lambda calling `S.fi(n)`
dotted, and for `fi(n)` called outside a lambda.

Expect: `mLam` replies `5` on rust.

## Done

Rust inlines the lambda's body at `w()`, and there the op's call is an expression. The expression arm
sent the message and gave `Value::Null` without waiting (src/codegen/rust/expressions.js, `isMemberCall`).
It waits for the reply unless the op is silent (`note.`), as a dotted call does, and as the bind path
(`genRustMemberCallAwait`) and the lambda's own arm already did. It reads no `launched`: a launched call
of a destructured op doesn't compile (filed below), and codegen reads of `launched` are tracked debt
(`__tests__/codegen/decides_nothing.test.js`).

Test: `__tests__/functions/inlined_bodies.test.js`, a second describe, with a lambda whose value is the
op's call. It fails on rust without the fix and passes on js, erlang, rust and browser.

### Probed

For `4`, with `fi` answered `5`; `note.` is silent. Run on the branch and on `main` (a scratch worktree).

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| lambda's value `w = () -> fi(n)` | 5 / 5 / **error** | 5 / 5 / 5 |
| `if (n > 0) fi(n) else 0` | error / error / **error** | error / error / 5 |
| own function's arg `dbl(fi(n))` | error / error / **error** | error / error / 10 |
| operand `fi(n) + 1` | error / error / error | same |
| operand in a lambda | error / error / error | same |
| silent `note.(n)`, then `return 1` | hangs / 1 / 1 | same |
| launched `fi(n)...` | refused: `No type for this Identifier` | same |

What's still failing on the branch, as on `main`, is filed:
- `fix-a-destructured-op-s-call-waits-by-where-it-stands-not-by-whether-it-replies`: the operand on every
  target, and `if` branch and arg on js and erlang, and the silent op on js. On rust the operand reads the
  raw awaited reply, where the `as` check's bind declared `(Integer)` needs it raw, so the one value
  can't be taken in the expression alone.
- `fix-a-launched-call-of-a-destructured-op-that-replies-fails-as-no-type`.

Not probed: a destructured op of two values in a lambda (the positional bind of one is
`fix-a-destructured-op-s-reply-bound-positionally-reads-null-on-erlang-and-rust`).

## Sent back from review (2027-01-02)

Rust's expression arm decides whether to wait by the op's name alone (`!expr.op.endsWith('.')`), not by the front end's `silentCall` mark, which the typer sets on an op whose profile has no `re`. That is a shared rule decided in one codegen (memory/compiler.md, "One rule, decided once"), and it regresses. With `/s`'s document `{ public: { fi: [{ args: ['Integer'], re: ['Integer'], writes: false }], g: [{ args: ['Integer'], writes: true }] } }`:
```brevity
use :g = "/s"
@top = (n Integer) -> {
  g(n)
  return 3
}
```
```
→ { id: '7', op: { top: 4 }, ty: 'Integer', fr: 'c' }
← main, rust:   { id: '1', op: { g: 4 }, ty: 'Integer', to: '/s', fr: ':top' }, then { id: '7', re: 3, ty: 'Integer', to: 'c' }
← branch, rust: { id: '1', op: { g: 4 }, ty: 'Integer', to: '/s', fr: ':top' }, then nothing: it waits for an answer that never comes
```
Erlang replies 3 on both. The same inside a lambda (`w = () -> { g(n); return 2 }`) replied 2 on main rust; on the branch it hangs, and answering its send gives `ex: { sil: 'error' }`.

Before readying again:
1. Rust waits by the lowered tree's silence (`silentCall` / `isSilentCall`), not the name's suffix; or fold this into `fix-a-destructured-op-s-call-waits-by-where-it-stands-not-by-whether-it-replies`.
2. Tests of the program above, handler and lambda, on every target.
