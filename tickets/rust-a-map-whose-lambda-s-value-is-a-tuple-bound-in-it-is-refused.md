---
created: 2026-12-18
---
# Rust: a map whose lambda's value is a Tuple bound in it is refused

Found reviewing `rust-a-tuple-bound-in-a-lambda-doesn-t-build` (2026-12-18). On `main` (2bfac507)
and that branch alike.

```brevity
@whole = (cs List[Text]) -> {
  List.map(cs) (c Text) -> {
    t = (c, k: 2)
    t
  }
}
```

js and erlang compile it; rust's compile throws `rust: a map's function has no value to map to`.
The same Tuple's field as the value (`t.k`) builds and replies (that ticket's tests), and a lambda
replying the Tuple whole outside a map (`w = (c Text) -> { t = (c, k: 2); return t }`, `w("a")`)
replies `['a', { k: 2 }]` on rust.

## Want

- A List function's lambda whose value is a Tuple bound in it maps to that Tuple on every
  target: `List.map`, a filter's and a reduce's neighbours checked.
- A runtime test, every target, beside `functions/loop_and_inlined_lambda_bodies.test.js`.
