---
created: 2026-12-12
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-several-values-reply-in-a-named-field-is-refused-with-one-error-everywhere
---
# A several-values reply in a named field is refused with one error everywhere

Follow-up of `the-reply-shape-matrix-builds-through-each-target-s-compiler` (its review).

Today: a read of several values replied in a named field is refused with an error that depends on
the place. In a handler, a private function, a class's function, a guard or a braced lambda's body
it says "'pair()' replies Integer, Integer, and this takes one value"; through a lambda, and for a
call on an instance in every place, it says "A reply's 'k' has no type":

```brevity
pair = () -> { return 1, 2 }
w = () -> pair()
return k: w()          \ "A reply's 'k' has no type"
return k: bx.pair()    \ likewise, in every place
```

Want: one error by form, as decided on 2026-12-10 in the matrix ticket: a named field "… and this
takes one value", wherever it stands. The two `REFUSED` rows in `__tests__/types/reply_shapes.js`
that write "A reply's 'k' has no type" are rewritten to it, and the compile test stays green.

Also (nit): the matrix's `guard` place is `if (1 < 2) { <form> }` then the form, so only the
guarded path runs; a condition from a param would run the fall-through too.

## Done

The one error came with `typed-tree-bindings-and-one-typing-pass` (0921876c): on `main`, a read of
several values in a named field says "'…' replies Integer, Integer, and this takes one value" in
every place, through a lambda and on an instance too, and the `REFUSED` rows already write it. No
row writes "A reply's 'k' has no type".

The nit: the matrix gains a `guard's fall-through` place (`if (2 < 1) { <form> }` then the form),
beside `guard` (`1 < 2`), both built by one `guarded(r, f, cond)`. Each guard row now has its
fall-through row. Test-only: `__tests__/types/reply_shapes.js`.

### Probed

The reply-shape report, run on each target. The compiler is `main`'s, so the `guard` rows are
`main`'s; `main` has no fall-through rows.

| Rows | js | erlang | rust |
|---|---|---|---|
| `guard` (main = branch) | 259/297 | 251/297 | 208/297 |
| `guard's fall-through` (branch) | 259/297 | 251/297 | 210/297 |
| several values, `named`, every place (refused, one message) | 16/16 | 16/16 | 16/16 |

The fall-through rows fail exactly where the guard rows fail (gaps `main` already had), with two
exceptions on rust. There, the fall-through passes and the guard doesn't: `a param of a class` and
its published param, `named`, reply `k: [2]` / `k: ["y"]` from the guard. That gap is filed as
`rust-a-param-instance-s-reply-returned-named-from-a-guard-goes-out-as-a-list`.

The matrix tests (`reply_shape_matrix`, `typing_pass_matrix`) are green on js, erlang, rust and
browser. Not probed: any guard condition other than a constant comparison.
