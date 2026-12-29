---
created: 2026-12-29
---
# Fix: a write through a lambda or a class's body isn't counted as one

Both are src/effects.js's.

Problem: a read-only param takes a lambda that writes its body's cell. This compiles, and should be
refused:

```brevity
look = (f () -> (Integer)) : Integer -> { return f() }
@w = {
  m *Integer = 0
  k = look(() -> {
    m <- 1
    return 1
  })
  return m + k
}
```

Problem: a class whose body calls the file's writer isn't said to write while constructing. This is
refused at `@go!` ("'@go!' never writes, so it shouldn't be named with '!'"), where `Box` is the fault;
named `Box!` it compiles.

```brevity
k *Integer = 0
step! = () -> {
  k <- k + 1
  return 1, 2
}
Box = () -> *{
  p, q = step!()
  @sum = { p + q }
}
@go! = { box = Box(); return box.sum() }
```

## Expect

1. **A lambda that writes its body's cell is a writing function,** and a read-only `->` param refuses it
   as it refuses `&g!` ("'look' takes a read-only function here, but … writes"). Decided with the user,
   2026-12-21: a function writing any cell not its own writes, its enclosing body's included; the body's
   own writes to its own cell don't make the body a writer. `checkReadOnlySlots` catches only
   `scope.write`; `writesCell` passes it by. The rule goes in a note.
2. **A class body's call of a writer outside it makes the class a writer while constructing:** "Class
   'Box' writes (step!(…)) while constructing, so it must be named 'Box!'"; through a destructure of an
   `if` of such calls too.

Tests: a `front` test of each refusal; the `Box!` form run on every target (`@go!` replies `3`).

## Merged from

- `a-read-only-param-takes-a-lambda-that-writes-its-body-s-cell`
- `a-class-calling-a-writer-in-its-body-is-not-said-to-write-while-constructing`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
