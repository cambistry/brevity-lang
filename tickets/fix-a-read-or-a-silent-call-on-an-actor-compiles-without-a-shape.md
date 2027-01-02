---
created: 2026-12-29
---
# Fix: a read, a silent call, or a `*` param's send compiles without a shape

From `every-name-and-call-has-its-type`'s review (2026-12-29), a follow-up of
`a-reply-held-whole-is-typed-by-what-its-source-says`.

Problem: a call on a value typed `Actor` or `Anything` is refused (notes/a-send-needs-a-shape-2026-12-29.md);
a published value's read and a silent call, both sends, compile, on `main` too.

```brevity
@Box = (n Integer) -> *{
  @n *Integer = 1
  @ping. = () -> { }
}
@read = (a Actor) -> { return a.n }        \ compiles; expect refused, as `a.who()` is
@silent. = (a Actor) -> { a.ping. }        \ compiles; expect refused
```

Expect: both refused with the call's message (`Cannot … 'a' is Actor, which gives no ops to send. Coerce it
to a shape with 'as'`), decided where the call's is (src/typing.js `send`), and typed by the shape once
coerced (`(a as @Box).n`, the note's `b = x.fetch`).

Tests: a `front` test of each refusal and of each coerced read's type; a runtime test of the coerced read,
every target.

## From `fix-a-star-param-isn-t-checked-where-it-s-given` (merged 2026-12-29)

_Fix: a * param isn't checked where it's given_

From `every-name-and-call-has-its-type`'s review (2026-12-29), on `main` too.

Problem: a `*` param's shape is what its uses send it, and src/typing.js (`shapeOf`) lets those sends
through on the claim that it's checked where it's given; it isn't.

```brevity
Box = () -> *{ @who = { return "b" } }
R = (inner *) -> *{
  @p = { return inner.zap() }
}
@go = {
  r = R(Box())        \ compiles: Box has no zap
  return r.p()
}
```

Expect: a construction giving a `*` param an actor whose class lacks a function the param's uses send is
refused there, naming it (as a written profile's is, `wrapped.front.test.js` "construction fails when method
missing"); one of no class known here is refused as a send with no shape.

Tests: a `front` test of the refusal; the wrapped tests passing.

## Merged from

- `fix-a-star-param-isn-t-checked-where-it-s-given`

Each holds its own history. Title before the merge: _Fix: a read or a silent call on an Actor compiles without a shape_.

## Done

On `t/a-send-is-checked-against-its-shape`, commit c6e8de363.

- `src/typing.js` `field`: the receiver is read as `dotCall`'s is (its in-place claim, a shape's class, its
  type). On an `Actor`, a read or a silent call with no shape, document or coercion is refused by
  `shapeless`, as a call is (`Cannot read 'count': …`, `Cannot call 'ping.': …`); on `Anything`, a silent
  call is. A coerced read is typed by its shape's reply.
- A field of `Anything` read bare (`a.k`) is left as it is: it's a term's field, and the reply matrix
  (`front/types/reply_shapes.js`, `types/reply_reads`) reads it by value. Refusing it broke that row in every
  place.
- `src/validate.js`, the construction's `*` param check: the arg's class comes from its type, so an inline
  construction (`R(Box())`) is checked too. An arg typed `Actor` or `Anything` is refused: `Cannot call 'zap'
  on 'a', given to 'R' as 'inner': it is Actor, which gives no ops to send. Coerce it to a shape with 'as'`.
- `src/codegen/rust/expressions.js`: a field read on a class instance takes the reply's one value, as a
  held instance's does; it gave the raw reply, so `x.count + 1` through an interface coercion was 1, not 4
  (the first readying's one failure, rust only).
- Tests: `front/types/a_send_needs_a_shape` (each refusal, the coerced reads' types) and
  `types/a_send_needs_a_shape` (the coerced reads, every target).

### Probed

| Source | Before (the ticket's) | After |
|---|---|---|
| `@read = (a Actor) -> { return a.n }` | compiles | `Cannot read 'n': 'a' is Actor, …` |
| `@silent. = (a Actor) -> { a.ping. }` | compiles | `Cannot call 'ping.': 'a' is Actor, …` |
| `return (a as @Box).n` | — | compiles, `Integer` |
| `x = a as { n () -> (Integer) }; return x.n` | — | compiles, `Integer` |
| `r = R(Box())`, Box lacking `zap` | compiles | `'R' requires '@zap' on ref param 'inner', but 'Box' does not have it` |
| `r = R(a)`, `a Actor` | — | `Cannot call 'zap' on 'a', given to 'R' as 'inner': …` |

Front 5997, js 5103 passed.

The `@`-entry shape literal (`a as { @n () -> (Integer) }`) parses in a class body and not in a function's:
`Unrecognized interface entry '@ n () -> (Integer)'`, the subject of
`fix-a-coercion-s-interface-is-read-by-another-syntax-at-file-and-class-level`.

## Sent back from review (2026-12-31)

Reviewed at c6e8de363. The refusals hold everywhere (handler, class function, lambda, local, cell;
bound `R(Box())`, `R(b)`, file level, a silent `inner.zap...`). A regression on rust, and the
coerced forms the ticket allows fail.

```brevity
@Box = (n Integer) -> *{
  @count *Integer = 3
}
pass = (x Anything) -> x
@viaShape = {
  x = pass(@Box(5)) as { count () -> (Integer) }
  c Integer = x.count
  return c + 1
}
rd = (a Actor) -> { return (a as @Box).count + 1 }
@viaParam = { return rd(@Box(2)) }
K = () -> *{
  @k = {
    x = pass(@Box(5)) as { count () -> (Integer) }
    c Integer = x.count
    return c + 1
  }
}
@inClass = { return K().k() }
```

| Sent | main | branch |
|---|---|---|
| `viaShape` | 4 every target | js, erlang 4; rust `ex: "'c': the destructure got 0 values for 1"` |
| `viaParam` | refused (`requires a type annotation`) | js `ex: error`; erlang, rust don't build (`Unsupported DotAccessExpr on Identifier`) |
| `inClass` | `ex: error` every target | the same (js reads `x__1.count`, a property) |

Unchecked, compiling on main and the branch:

```brevity
Box = () -> *{ @who = { return "b" } }
R = (inner *) -> *{
  @p = { return inner.zap() }
  @q = { return inner.k }
}
@chained = { return R(Box()).p() }
@chainedActor = (a Actor) -> { return R(a).p() }
@read = {
  r = R(Box())
  return r.q()
}
```

`r = R(Box())` and `r = R(a)` are refused; the chained constructions aren't; nor is `inner.k`,
a read Box doesn't answer.

1. Rust: a coerced read held in a typed local replies 4 (the field-read change in
   src/codegen/rust/expressions.js takes the reply's value twice).
2. `(a as @Box).count` on a param `a Actor` replies 4 on every target.
3. A coerced read in a class's function sends it, on every target: `inClass` replies 4.
4. The `*` param check covers a construction wherever it stands, chained included, and a read
   the param's uses make (`inner.k`).
5. Each in `types/a_send_needs_a_shape` (every target) and its front test.

## Done again (2026-12-31)

A fixup of this child's commit on `t/a-send-is-checked-against-its-shape` (1ede0dfc2).

1. **A coerced read is its op's call, lowered in the front end.** The typer (`field`, src/typing.js)
   decides a read of an Actor or Anything that `as` or a shape makes a send; the node stayed a
   `DotAccessExpr`, and each target guessed how to read it (erlang and rust refused
   `(a as @Box).count` on a param; js read `x__1.count` in a class). The typer lowers it to the
   call it is (`DotCallExpr`, no args), so every target sends it as it sends `x.count()`.
2. **Rust's one-value read reverted.** The field-read change in src/codegen/rust/expressions.js took
   the reply's one value, which a typed bind then took again (`'c': the destructure got 0 values
   for 1`); with the read lowered it isn't needed, and is gone.
3. **A `*` param's check, wherever the construction stands** (`validateBody`, src/validate.js): every
   construction of a class with `*` params in a statement, sent to at once (`R(Box()).p()`), given as
   an arg, or bound, not only a bind's value; and a read of the param (`inner.k`, a silent call
   `inner.ping.`) is a use its class must answer, as a call is.
4. Tests: `viaParam`, `heldTyped`, `inClass` in `types/a_send_needs_a_shape` (every target); front:
   the read lowered to its call, a `*` param given in a chained construction, an arg, and a read.

### Probed

| Shape | js | erlang | rust | browser |
|---|---|---|---|---|
| `viaShape` (`c Integer = x.count`, `x` coerced) | 4 | 4 | 4 (was the destructure ex) | 4 |
| `viaParam` (`(a as @Box).count`, `a Actor`) | 4 (was `ex: error`) | 4 (didn't build) | 4 (didn't build) | 4 |
| `inClass` | 4 (was `ex: error` on main) | 4 | 4 (was `ex: error`) | 4 |
| the read in a lambda, through a cell (`held *Anything`) | 4 | 4 | 4 | — |
| `R(Box()).p()`, `R(a).p()` (`a Actor`), `keep(R(Box()))`, `Q(Box())` reading `inner.k` | refused | | | |
| `W(Box()).w()`, `w = W(Box())`, Box answering `who` | compile | | | |
| front `types/a_send_needs_a_shape` (13), runtime (32 across 4 targets) | pass | | | |

## Sent back from review (2026-12-31, second)

Reviewed at 1ede0dfc2. The send-back's cases are right on every target (`viaShape`, `viaParam`, a handler's
`(a Actor)` param, `inClass`, a lambda in a class's function, a coerced writer then a read), and the `*`
param check holds (chained, in a class's function and a lambda, `R(a)` of an `Actor`, a read through the
param; `W(Box()).w()` replies `b` everywhere). The read isn't its call everywhere: on rust, as an operand
or interpolated, with the shape alone in its file.

```brevity
@Box = (n Integer) -> *{
  @count *Integer = 3
}
pass = (x Anything) -> x
@operand = {
  x = pass(@Box(5)) as { count () -> (Integer) }
  return x.count * 10
}
@interp = {
  x = pass(@Box(5)) as { count () -> (Integer) }
  return "n=#{x.count}"
}
```

```
→ { id: '1', op: 'operand', fr: 'c' }
js, erlang  ← { id: '1', re: 30, ty: 'Integer', to: 'c' }
rust        ← { id: '1', re: 0, ty: 'Integer', to: 'c' }              (main the same)
→ { id: '2', op: 'interp', fr: 'c' }
js, erlang  ← { id: '2', re: 'n=3', ty: 'Text', to: 'c' }
rust        ← { id: '2', re: 'n=[3]', ty: 'Text', to: 'c' }           (main the same)
```

Written as a call, `x.count() * 10`, rust replies 30. Rust's code for the read is a member read on an
instance, `self.child_box__pub_dispatch_at(bv_inst_id(&x__1), "count", &json!({}), "", "__parent")`, its
packed reply read as a number; for the call, the same dispatch through `bv_call_in` and
`bv_as(…, "Integer")`. In a file holding the other probed shapes too, the same read replied 30 and `n=3`:
whether it's lowered hangs on what else is in the file.

Before readying again (a fixup of this child's commit on `t/a-send-is-checked-against-its-shape`):
1. A coerced read is its op's call wherever it stands, an operand and an interpolation included: rust
   replies 30 and `n=3` for the shapes above, each alone in its file, as js and erlang do.
2. Why it's lowered in one file and not the other found, and made one rule.
3. `operand` and `interp` in `types/a_send_needs_a_shape`, every target.

## Done again (2027-01-01)

1. **A coerced read is its op's call wherever it stands.** Rust reads an op on an instance two ways. Where it knows the instance's class, it calls the instance's dispatch directly (`child_<class>_dispatch_at`, `src/codegen/rust/expressions.js`). Otherwise it sends by the value's address, through `bv_as`. The direct read returned the packed reply, `[3]`, and left each caller to take its one value. A bind did; an operand (`0`, a packed list read as a number) and an interpolation (`n=[3]`) didn't. It takes the one value itself now (`ONE_TAKEN`, `BvObject::pack(&_r).one()`), as the read of an instance held in a cell, just above it, already did. Rust replies 30 and `n=3`, as js and erlang do.
2. **Why one file and not the other.** `x = pass(@Box(5)) as { count () -> (Integer) }` binds `x` to `pass`'s reply, and the coercion doesn't retype it. `pass`'s reply takes the type its callers give it (its arg `argHeld`). With `@Box` the only thing passed, `x` is `:Box`, so rust knows the class and reads directly. In `types/a_send_needs_a_shape`'s script, `pass` is given a singleton too, `x` is `Anything`, and the read goes by address, which took its one value. The one rule: a read on an instance is its reply's one value, either way; which way rust reads it is its own choice, and now gives the same value. Whether a coerced value should be typed by its shape (so the route no longer depends on the file) is a question for `notes/a-send-needs-a-shape-2026-12-29.md`, which types the sends, not the value.
3. **Test:** `__tests__/types/a_send_needs_a_shape.test.js`, a script of its own, where `@Box` is the only class passed: `operand` (30) and `interp` (`n=3`). It fails on rust without the fix and passes on js, erlang, rust and browser. In the file's main script, the cases would go by address, and wouldn't reach the direct read.

4. **The mutation test** (`__tests__/syntax/mutation.test.js`, seed 1) drew a mutant that deletes a trailing comma in a multi-line tuple (`...t = (1, 2, 3,)`). It compiles to the same tree, which is the inverse of the trailing comma it already accepts inserted, and it had no equivalence. It's accepted as "a trailing comma deleted". The branch's new test scripts shift what the seed draws; on `main` the test passes.
5. **Rebased on `main`** (5f9ac1f59). One conflict, in `a-grant-reaches-a-callee-known-by-value-or-by-its-document`'s commit: `main` moved `extract` from `index.js` and the page's `brevity.js` into `src/extract.js`. The grant's change (the extract passes given the used files' documents, `remoteDocsByPath` in `src/remote_docs.js`) is made there. js project 5141.

### Probed

| Probe | Before | After |
|---|---|---|
| the send-back's `operand`, alone in its file, rust | `0` | `30` |
| the send-back's `interp`, alone in its file, rust | `n=[3]` | `n=3` |
| the same, js | `30`, `n=3` | the same |
| `x`'s type, alone vs in the test's script (`compileTree`) | `:Box` vs `Anything`; the rust read direct vs `bv_as` by address | the same routes, one value either way |

## Sent back from review (2027-01-02)

The last send-back's `operand` (30) and `interp` (`n=3`) are right on rust. But the first send-back's point 1 is back on rust wherever `x` is typed `:Box`: the new one-value take on rust's direct instance read (`ONE_TAKEN`, `src/codegen/rust/expressions.js`) is taken again by a typed bind.
```brevity
@Box = (n Integer) -> *{
  @count *Integer = 3
}
pass = (x Anything) -> x
@typed = {
  x = pass(@Box(5)) as { count () -> (Integer) }
  c Integer = x.count
  return c + 1
}
```
```
→ { id: '1', op: 'typed', fr: 'c' }
← main, rust:   { id: '1', re: 4, ty: 'Integer', to: 'c' }
← branch, rust: { id: '1', ex: { typed: "'c': the destructure got 0 values for 1" }, to: 'c' }
```
js and erlang reply 4 on both. The test misses it: in its script `x` is `Anything` and the read goes by address, and the `operand`/`interp` script has no typed bind.

Before readying again:
1. The direct read's value is taken once, whether a typed bind, an operand or an interpolation reads it.
2. Add `typed` (above) to the `operand`/`interp` script, on every target.
