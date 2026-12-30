---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-class-can-t-use-the-file-s-function-as-a-value
---
# Fix: a class can't use the file's function as a value

Problem: `&double`, in a class, of the file's `double`.

```brevity
double = (n Integer) -> n * 2
larger = (a Integer, b Integer) -> a > b
plus = (x Integer, i Integer) -> x + i
take = (v Anything, k: Anything) -> v
apply = (h (Integer) -> (Integer), n Integer) -> h(n)
g = (x Integer) -> x
p = (x Text) -> x
own = { 5 }
term R(Integer, f: () -> (Integer))

B = () -> *{
  ov = (f (Integer, Integer) -> (Integer)) -> over([3, 3], &f)
  @value = { f = &double; return f }
  @given = { return take(&double, k: 0) }
  @called = { return apply(&double, 4) }
  @sorted = { return List.sort([3, 8], &larger) }
  @over = { return ov(&plus) }
  @field = { r = R(0, f: &own); return r.f() }
}
C = () -> *{
  h = (&g, &p)
  @one = { return 1 }
}
```

| From an instance | js | erlang | rust | expect |
|---|---|---|---|---|
| `value`, `given` | error | `#<:~B:1:~double>` | the same | `#<:~double>` |
| `called` | error | error | error | `8` |
| `sorted` | error | error | right | `[8, 3]` |
| `over` | error | error | error | `[3, 4]` |
| `field` | error | error | error | `5` |
| `C`'s `one`, `h` unused | error; made at file level, the file doesn't start: "g is not defined" | `1` | `1` | `1` |

## Expect

- **The front end marks the reference as an enclosing actor's function,** as it does a call of one
  (`outerFnCall`, src/outer_reads.js); `FnRef.reaches` says only `function`, and each codegen looks the name
  up in its own actor's functions. Every target reads the mark: the value's address is the file's
  (`#<:~double>`, notes/addresses-are-rooted-at-the-file-2026-12-19.md), and a call through it reaches the
  file.
- **An overload of file functions held by a class is the same reference,** on js the cause of `C`'s error:
  an overload of the class's own functions works.

`Box(&own)`, a construction's arg made at file level, replies `5` on every target today.

Tests: a `front` test of the mark; a runtime test of each row on every target.

## Merged from

- `an-enclosing-actor-s-function-as-a-value-in-a-class-is-addressed-as-the-class-s`
- `a-class-naming-a-file-function-by-reference-errors`
- `a-class-holding-an-overload-fails-every-call-on-js`
- `an-own-function-as-a-class-s-construction-arg`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-function-value-reaches-the-function-it-names`, this child's commit, on `main` 45ea535e2.

- **The front end marks the reference:** in a class, `&double` of an enclosing actor's function is
  `outerFn` (src/outer_reads.js `checkFnRef`, as `checkCall` marks a call), and src/call_to.js gives it
  the `to` its call has (`static double in (file), 1 up`), the file's with its address rooted at the
  file, `to.at` (`#<:~double>`). `FnRef.to` is in the contract.
- **Every target reads the mark:** the value is `to.at`; a call through it, given to a function, a sort,
  a map or reduce, a term's field, reaches the file through that address (erlang's and rust's List
  functions call it through its value, as a held one's). js makes the value's call to the chain's
  actor (`#childSend(#_up(up), …)`).
- **A class's tuple of the file's functions is an overload,** as one of its own is: the parser's
  `clausesOf` (src/parser.js `settleClauseCalls`) finds a name's clauses in the actor, else the nearest
  enclosing actor that has them, the file last. `C`'s `h(3), h("x")` reply `3, "x"` on every target.

An enclosing class's function (`&k` in `N`, declared in `A`) works on js (`#<:~A:1:~k>`, under the
chain's actor); erlang and rust refuse it by name as they compile, an instance's address being the file
actor's to publish: filed as `fix-an-enclosing-class-s-function-as-a-value-has-no-address-on-erlang-and-rust`
(Exterminate).

Tests: `__tests__/front/functions/fn_ref.front.test.js` (the mark: the file's, an enclosing class's, an
own function's, a param's), `__tests__/classes/file_function_as_a_value.test.js` (each row, every target).

### Probed

Run; `main` 45ea535e2.

| From an instance | main: js / erlang / rust | branch, every target |
|---|---|---|
| `value`, `given` | error / `#<:~B:1:~double>` / the same | `#<:~double>` |
| `called` | error, each | 8 |
| `sorted` | error / error / `[8, 3]` | `[8, 3]` |
| `over` | error, each | `[3, 4]` |
| `field` | error, each | 5 |
| `C`'s `one`, `h` unused | error / 1 / 1 | 1 |
| `C`'s `h(3), h("x")` | refused, "'h' is a tuple, which isn't called" | `3, "x"` |
| `N`'s `apply(&k, 1)`, `List.map([1, 2], &k)` | error / error / doesn't build | js 101, `[101, 102]`; erlang, rust refused |
