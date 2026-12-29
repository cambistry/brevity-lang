---
created: 2026-12-29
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
