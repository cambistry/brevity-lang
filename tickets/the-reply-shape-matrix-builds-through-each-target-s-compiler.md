---
created: 2026-12-09
---
# The reply-shape matrix builds through each target's compiler

Follow-up of `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target` (2026-12-09).

Today: `__tests__/types/reply_shape_matrix.test.js` compiles each shape with `compileSource`, which
stops at Brevity's codegen. On erlang that misses what `erlc` refuses (an unbound variable), on
rust what `cargo` refuses, and on js a name the generated code reads but never binds (it fails only
as it runs). That ticket's review probe, which sent the shapes through `compileActor`, found 40
shapes the matrix passed and `erlc` refused (a lambda capturing a class-typed param or a rest
param), and a rust build failure in a lambda capturing a rest param. All of those are fixed there.

Want: the matrix catches those too.
- Erlang: each shape through `compileActor` (`erlc` and load). 815 shapes took about a minute in
  the probe; cheaper if the shapes of one place share a module.
- Rust: one `cargo` build per shape is over an hour. Folding the shapes into a few actors (each
  shape's function named apart, the shared declarations once) would make it a few builds.
- Js: a name read and never bound shows only when the code runs; running each shape once (one
  call of `f_shape` with its params given) would catch it on js and browser.

Decide which of these the suite should pay for, against its run time.

## Decision (2026-12-09, a default)

Every shape that compiles goes into one actor (a class's place into one class in it), each shape
its own function with a public handler calling it: one build a target (`compileActor`: `erlc`,
`cargo`), and each shape run once, its reply checked to carry no exception. The per-shape codegen
tests stay: they name the shape that broke, and check the refusals' messages.

## Blocked (2026-12-09)

Waits on tickets, each a bug the built and run matrix finds (it's red without them):
- `a-function-value-passed-to-a-class-s-function-errors` (js, erlang; 5 shapes)
- `erlang-a-lambda-local-reading-an-instance-s-field-replies-null` (10)
- `erlang-an-untyped-bind-of-an-anything-param-sends-it-as` (6)
- `rust-reply-shapes-that-don-t-build` (four; no place's actor builds)
- `a-lambda-local-replying-a-captured-list-or-calling-a-captured-actor` (js and browser, a
  captured List replied bare: 3)

Done, on `t/the-reply-shape-matrix-builds-through-each-target-s-compiler` (`WIP:` commit):
- `__tests__/types/reply_shape_matrix.test.js`: each read has its runner's args (`arg`) and its
  reply (`re`, `ty`). Every shape that compiles goes into one actor a place (`placeSource`; the
  class's in `K`, held as `k`), each its own `f_N` with a handler `r_N` calling it; one describe a
  place builds it (`createActor`) and sends each `r_N` once, matching the exact reply. One actor for
  all 815 ran out of memory on js: each failure's stack carries the whole module as a `data:` URL.
  Per place it builds in about half a second on js and runs 2 to 3 ms a shape.
- Fixed: a call's arg check took an unbraced lambda's body for the arg (`() -> 1` refused as
  `Integer`): `extractCallArgs` (src/validate.js) unwraps a dot call's arg holder once, by its
  `positional`, not by `.expr`. Filed the gap behind it:
  `a-lambda-passed-as-an-arg-is-not-checked-against-its-param` (To Do).
- Fixed: js, a forwarded reply of named fields holding a List made `(_s) => { "k": … }`, a block,
  not an object (a syntax error): `genReBody` parenthesizes it.
- Js and browser: 1602 of 1610 pass; erlang 783 of 815 alone-checked (the class's other failures
  are a cascade); rust builds no place.

Next, once they land: rebase onto `main`, run the matrix on js, erlang, rust and browser, expect
green; add a test that an unbraced lambda passes as an arg (src/validate.js) and that a named List
reply forwards on js (or name the matrix rows that cover them); probe; full suite; `review.mjs`.
