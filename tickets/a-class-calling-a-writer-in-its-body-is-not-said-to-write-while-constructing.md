---
created: 2026-12-24
---
# Fix: a class calling a writer in its body isn't said to write while constructing

From `a-destructure-of-an-if-of-calls-of-several-values-fails-at-run-time`'s probe (2026-12-24); on
`main` too.

Problem:

```brevity
k *Integer = 0
pair = () -> { return 1, 2 }
step! = () -> {
  k <- k + 1
  return 1, 2
}
Box = () -> *{
  p, q = step!()
  @sum = { p + q }
}
@go! = {
  box = Box()
  return box.sum()
}
```

This is refused as `'@go!' never writes, so it shouldn't be named with '!'`: `Box`'s body calls the
file's writer, which writes the file's `k`, yet `Box` isn't said to write while constructing
(src/effects.js, the constructor's check), so neither is `Box()`.

Expect: `Class 'Box' writes (step!(…)) while constructing, so it must be named 'Box!'`, and with
`Box!`, `@go!` compiles and replies `3`.

## Expect

- A class body's call of a writer outside it (the file's, another actor's) makes the class a writer
  while constructing, as a cell set past it does; the same through a destructure of an `if` of such
  calls.
- A `front` refusal test, and a runtime test of the `Box!` form on every target.

## Closed (2026-12-29)

Merged into `a-write-through-a-lambda-or-a-class-body-isn-t-counted`.
