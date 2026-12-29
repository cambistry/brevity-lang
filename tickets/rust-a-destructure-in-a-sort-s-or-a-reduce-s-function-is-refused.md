---
created: 2026-12-21
---
# Fix: Rust refuses a destructure in a sort's or a reduce's function

Follow-up of `rust-a-destructure-in-a-list-function-s-lambda-replies-null`, which fixed a
destructure in a map's, a filter's, a find's and an `over`'s function on rust.

Problem:

```brevity
mixed = () -> (7, b: "y")

@sorted = {
  ys List[Integer] = List.sort([3, 1, 2]) (v Integer) -> {
    x Integer, b: y Text = mixed()
    k Integer = x - v
    return k
  }
  return ys
}

@summed = {
  r Integer = reduce(0, [1, 2, 3]) (acc Integer, v Integer) -> {
    x Integer, b: y Text = mixed()
    return acc + v + x
  }
  return r
}
```

js and erlang reply `[3, 2, 1]` and 27, rightly. rust refuses both at compile, on `main`: the sort
with "A sort's function is its binds and a value" (src/codegen/rust/expressions.js allows only
`TypedAssign` and `Assign` there), the reduce with "Rust catch body: unsupported statement
DestructureAssign" (a reduce with statements before its value goes through `genRustLabelExitLoop`).
The same for a sort by comparator (`(a Integer, c Integer) -> { x Integer, y Integer = pair() … }`)
and an untyped or a positional destructure.

Expect: the destructure's values on every target, in a shared test beside
`__tests__/destructure/in_a_list_function_s_lambda.test.js`.

## Closed (2026-12-29)

Merged into `rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies`.
