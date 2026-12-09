---
created: 2026-12-09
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
