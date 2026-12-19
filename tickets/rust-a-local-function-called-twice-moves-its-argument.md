---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-local-function-called-twice-moves-its-argument
---
# Rust: a local function called twice moves its argument

From the review of `rust-a-recursive-local-function-s-destructure-has-no-generation`.

```brevity
@twice = (n Integer) -> {
  g = (k Integer) : Integer -> k + 1
  a Integer = g(n)
  b Integer = g(n - 1)
  return a + b
}
@after = (n Integer) -> {
  f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
  a Integer = f(n)
  return a + n
}
```

Each, in a script of its own, fails cargo on rust, on `main` (d051ea69) and on that ticket's branch
alike: ``borrow of moved value: `n__1` ``. The body inlined at the typed bind takes the argument by
move (`let k: BigInt = n__1;`), and the handler's param is read again after. The recursive form called twice
(`a Integer = f(n)`, `b Integer = f(n - 1)`, `return a + b`) replies 30 for 4 on js and erlang.
`twice` and `after` were run on rust only: 9 and 28 for 4, worked by hand.

Want: an argument bound to an inlined body's param is not moved out of a name read again. Tests:
both functions, and the recursive one called twice, every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a local function called twice`
- `a recursive local function's param read after`
- `a recursive local function called twice`

## Done

The fix is on `main`: `twice` by its own clone (2bfac507), `after` and the recursive one called
twice by `rust-a-recursive-local-function-s-destructure-has-no-generation` (landed), which calls
a recursive local function through its value, borrowing the argument. The branch adds
`__tests__/functions/local_function_argument_read_again.test.js`, the three cases (9, 28, 30 for
4), green on js, erlang, rust and browser. It changes no code.

### Probed

The branch changes only a test, so `main` and the branch are the same code (e3078268f).

| Shape | js | erlang | rust |
|---|---|---|---|
| handler, local function called twice (`twice`) | 9 | 9 | 9 |
| handler, recursive local, param read after (`after`) | 28 | 28 | 28 |
| handler, recursive local called twice | 30 | 30 | 30 |
| a class's function, `twice` | 9 | 9 | 9 |
| a class's function, `after` | 28 | 28 | 28 |
| a Text argument read again (`g(t)`, `g(t)`, `+ t`) | `<x><x>x` | `<x><x>x` | `<x><x>x` |
| an untyped local and untyped binds (`g = (k Integer) -> k + 1`, `a = g(n)`) | 14 | 14 | 14 |

Not probed: file level (a local function is a handler's or a function's; a file's own function
called in its body is `a-function-passed-to-another-file-actor-is-refused-unhandled`'s ground).
