---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/commit/45ea535e2caa4b8596f8a6bf60a8e2eed0a832a9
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

## Done

On the parent's branch, `t/the-compiler-refuses-what-doesn-t-fit` (20d0b8caf). The rule is in
`notes/a-lambda-writing-its-body-s-cell-writes-2026-12-29.md`, on the branch.

1. **A lambda that writes its body's cell is a writing function** in a read-only slot: "'look'
   takes a read-only function here, but this one writes (m <- …). Its param type would need '=>'";
   a typed `->` bind the same, where it said "'f' writes (m <- …), so it must be named 'f!'". The
   lambda's walk (src/effects.js, `Function`) keeps its first write to a cell of the body it's in
   (`bodyWrites`), and `checkSlot` reads it as it reads `scope.write`'s. A cell the lambda
   declares, or a read of the body's, stands.
2. **A class's body calling a writer outside it** is named for it: "Class 'Box' writes (step!(…))
   while constructing, so it must be named 'Box!'", through an `if` too. Why it said `@go!`: each
   actor's checks ran in turn, the file's functions before `Box`'s constructing, so `@go!` was
   refused for a `!` resting on `Box()`. Every class's constructor check runs first now.

Also, found by the mutation run (`return f= (1)`, `main` too): a function param rebound to a value
that isn't a function (`f = 1`) compiled. Refused now as any rebind of another type is: "Cannot
bind 'f' to a value that is Integer: a rebind keeps the name's type, (Integer) -> (Integer)".
Superseded by `a-name-can-be-bound-to-something-else-after-it-s-bound` (47f7bcfcb), whose rule says
it: "'f' is bound to a function, which is never bound again (line 3): bind a new name"; that
ticket's test holds the case.

Tests: `front/functions/writes_through_lambdas_and_classes.front.test.js` (new); runtime `classes/constructing_writer.test.js` (new:
`Box!`, `@go!` replies `3`, `k` is `1`), green on js, erlang, rust and browser.

### Probed

`main` (fa0ef06b6) beside the branch, compiled on js, erlang and rust: each line the same on all
three. Nothing went from refused to compiling; the `Box!` form compiled on both, and runs.

| Shape | `main` | branch |
|---|---|---|
| `look(() -> { m <- 1; return 1 })`, `m` the body's cell, `look` taking `() -> (Integer)` | compiles | refused |
| `f () -> (Integer) = () -> { m <- 1; return 1 }` | "'f' writes …, must be named 'f!'" | "'f' takes a read-only function here …" |
| the same into `look!` taking `() => (Integer)`; a lambda's own cell; `look(() -> m)` | compiles | compiles |
| `Box` calling `step!()` in its body (`p, q = step!()`, or of an `if` of two) | "'@go!' never writes" | "Class 'Box' writes (step!(…)) while constructing" |
| `Box!` the same | compiles | compiles; runs |
| `f = 1`, `f` a `(Integer) -> (Integer)` param; `return f= (1)` | compiles | refused |
| `f = (x Integer) -> x`, `f` the same param; `n = "a"`, `n Integer` | compiles; refused | the same |
