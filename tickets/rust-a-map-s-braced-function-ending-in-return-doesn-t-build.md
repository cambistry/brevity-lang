---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-map-s-braced-function-ending-in-return-doesn-t-build
---
# Rust: a map's braced function ending in `return` doesn't build

Found working `the-checks-meet-no-unknown-type`. On `main`, js and erlang compile this; rust
refuses it ("rust: a map's function has no value to map to", `src/codegen/rust/expressions.js`,
the `List.map` inliner):

```brevity
@go = {
  ys List[Text] = List.map(["p"], (a Text) -> {
    t Text = a
    return t
  })
  return ys
}
```

The same function ending in `t` builds. The inliner takes the body's last line as its value and
doesn't take a `return`'s. Check the other inlined slot functions (`reduce`, `List.sort`, a
filter) for the same.

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it in full. Covered: `List.map(…, (x Integer) -> { return n })` (`lambda_captures_per_call.test.js:84`). Wants: its own shape, a statement before the `return` (`t Text = a`, then `return t`); the `reduce`, `List.sort` and `filter` neighbours (not probed on rust either).

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/rust-a-map-s-braced-function-ending-in-return-doesn-t-build`.

- The map's shape builds on `main` (Rechecked). Its neighbours, probed as the ticket asks: a
  filter, a `reduce` and a sort by a key take a braced function with a bind before its value on
  js and erlang; rust refused the sort, by a key and by a comparator ("A sort's function is one
  expression"). A sort's braced function is its binds, then its value, its last line or a
  `return` of one value, a bare name read as it's bound (`SortByExpr`, src/codegen/rust/expressions.js).
- A filter's function ends in its test, on every target (a `return` there is refused, the front
  end's rule): the test ends it so.
- Test, `functions/list_function_braced_return.test.js`: a map, a filter, a reduce, a sort by a key
  and by a comparator, each a bind before its value; js, erlang, rust, browser.

### Probed

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `List.map(…, (a Text) -> { t Text = a; return t })` (ticket) | right, all | right |
| `List.filter(…) (x Text) -> { ok Boolean = …; ok }` | right, all | right |
| `reduce(0, …) (acc Integer, x Integer) -> { s Integer = acc + x; return s }` | right, all | right |
| `List.sort(…) (x Integer) -> { k Integer = 0 - x; return k }` | right / right / refused | `[3, 2, 1]` |
| `List.sort(…) (a Integer, b Integer) -> { up Boolean = a < b; return up }` | right / right / refused | `[1, 2, 3]` |
