---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-positional-destructure-of-a-mixed-reply-binds-the-whole-tuple
---
# A positional destructure of a mixed reply binds the whole tuple

A regression, found rechecking `a-positional-destructure-of-an-instance-s-mixed-reply` on `main`
(7be6f761), 2026-12-15. That ticket's erlang and rust error ("takes one positional value, and got
2") is gone, but the destructure now binds the whole tuple, on every target, js included, and for
an own function too (`(n) = own()`), while its type says Integer:

```brevity
Box = *(n Integer) -> {
  @mixed = () -> { return n, label: "box" }
}
@sole = {
  b = Box(1)
  (n) = b.mixed()
  return :n
}
```

| | js | erlang | rust |
|---|---|---|---|
| reply | `re {n: [1, {label: 'box'}]}, ty {n: 'Integer'}` | the same | `re` the same, `ty {n: ['Integer', 'Tuple']}` |

Wanted: `re {n: 1}, ty {n: 'Integer'}`. A `ty` of Integer over a tuple `re` breaks
notes/every-name-is-typed-2026-12-08.md. Runtime tests on every target, instance and own function;
`a-positional-destructure-of-an-instance-s-mixed-reply` is then done by the same fix.

## Done

- `(n) = v` is turned into the plain bind `n = v` when v's type isn't a tuple's (src/validate.js
  `soleBind`); a call's reply typed by its shape (`(Integer, label: Text)`) wasn't counted as
  one, so `n` bound the whole tuple, typed as it. A shape is a tuple's type: the destructure stays
  one, and takes its one positional value, on every target.
- Rust: an instance's reply comes back untagged; a destructure of it read its named values as a
  second positional unless its pattern named one ("takes one positional value, and got 2"). A
  reply typed with named values is read as such too (src/codegen/rust/statements.js
  `replyObject`).
- Test: `__tests__/destructure/positional_count.test.js`, "one name in parens takes a mixed
  reply's one positional value…", every target: an instance's, an own function's, a typed one.

`a-positional-destructure-of-an-instance-s-mixed-reply` (To Do) is the instance case of this, and
done by the same fix: its move is yours.

### Probed

js, erlang and rust, `main` (2bfac507) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| `(n) = b.mixed()`, b an instance replying `n, label:` | `{ n: [1, { label: 'box' }] }`, ty `Integer` (rust `['Integer', 'Tuple']`) | `{ n: 1 }`, `{ n: 'Integer' }`, all three |
| `(n) = own()`, own replying `7, label:` | the same, whole tuple | `{ n: 7 }`, all three |
| `(n Integer) = own()`, `n + 1` | not run | `8`, all three |
| `m, :label = b.mixed()` | not run | compiled: read `shaped` as before |
