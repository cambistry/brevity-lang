---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-through-a-function-param-reaches-another-name-than-the-param-s
---
# Fix: a call through a function param reaches another name than the param's

Problem: rust takes `&f`, of a param holding a function value, for the own function `f`. From the review
of `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag` (2026-12-29); the same on
`main` (65bd5e8d3).

```brevity
one = (x Integer) -> x + 1
run1 = (f (Integer) -> (Integer), a Integer) -> f(a)
twice = (f (Integer) -> (Integer), a Integer) -> {
  x Integer = run1(&f, a)
  y Integer = run1(&f, x)
  return y
}
@t = { x Integer = twice(&one, 1); return x }
```

js and erlang reply `re: 3, ty: 'Integer'`. Rust's build fails:
`error[E0599]: no method named 'f_fn' found for mutable reference '&mut Actor'`.

Problem: js binds a param named `f!` under one name and calls it by another. Found trying examples for
`a-grant-reaches-a-callee-known-by-value-or-by-its-document`.

```brevity
a *Integer = 0
@a = () -> a
twice! = (f! () => ()) -> {
  f!()
  f!()
}
@go! = () -> { twice!(() -> { a <- a + 1 }) }
```

The js module doesn't load: `SyntaxError: Private field '#dispatch' must be declared in an enclosing class`.
The arm's params are bound as `const [f!] = _s.positional`, while its calls read `f$w`. Named `f`, the same
runs. Erlang's and rust's generated code holds no `f!`; neither was run.

## Expect

A call through a param, or a `&` of one, names the param's binding, as the front end resolves it
(notes/codegen-decides-nothing-2026-12-22.md), not an own function of its spelling, nor a name mangled
apart from the one bound.

1. **`&f` of a param passes the value it holds:** `t` replies `3` on every target; given a lambda in place of
   `&one`, and from a class's function, the same.
2. **A param named with a `!` (or a `.`) is bound and called by one name:** `go!` leaves `a` at 2, on every
   target.

Tests: a runtime test of each on every target.

## Merged from

- `rust-a-function-param-passed-on-by-reference-to-another-function-doesn-t-build`
- `js-a-function-param-named-with-a-bang-generates-invalid-code`

Each holds its own history.

## Done

On `t/a-function-value-reaches-the-function-it-names`, this child's commit, on `main` 45ea535e2.

1. **`&f` of a param passes the value it holds,** on rust. The front end marks each `&` by what it
   reaches (`FnRef.reaches`, src/names.js: `function`, `lambda` or `value`). Rust's inlining of a call
   with a function arg read every `&f` as a function of that spelling: `self.f_fn(…)`, or no build
   where there's none. It now reads `reaches`, and a `&` of a value is called through the value it
   binds (src/codegen/rust/statements.js, both inlining sites).
2. **A param named with a `!` or a `.` is bound by the name it's called by,** on js. Its binding wrote
   the name as spelled (`const [f!] = …`) while its reads go through `jsIdent` (`f$w`). Every binding
   in `genDestructure` now goes through `jsIdent`, and a named param's wire key stays as spelled
   (src/codegen/javascript/expressions.js).

Tests: `__tests__/functions/function_param_passed_on.test.js`: `&f` of a param given `&one` (with an own
function `f` in the file), given a lambda, and from a class's function; `f!` called twice; `g.` called
silent. On every target.

### Probed

Before this child: rust and js's failures from the branch's generated code (d18fc84d4), the rest as the
ticket recorded them on `main`; after it, by the test:

| | js | erlang | rust |
|---|---|---|---|
| `t` | `3` | `3` | no build (`f_fn`) → `3` |
| `go!`, then `a` | no load (`const [f!]`) → `2` | not run → `2` | not run → `2` |
