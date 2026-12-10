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
