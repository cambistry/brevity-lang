---
created: 2026-12-15
---
# A returned `if` of calls of several values fails at run time

A regression, found rechecking `one-answer-to-what-a-call-replies` on `main` (7be6f761),
2026-12-15. Its review table (2026-12-09) lists these as refused ("A reply's value has no type:
nothing gives one"); they now compile and fail when run: js "'_': the destructure got 2 values for
1", erlang `error`.

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }
Box = *{ @pair = { return 5, 6 } }
```

| Shape |
|---|
| `fw = () -> { return other() }`, `fp = () -> { return pair() }`, `return if (n == 0) fp() else fw()` |
| `b = Box()`, `return if (n == 0) b.pair() else b.pair()` |
| `l = () -> { return 3, 4 }`, `return if (n == 0) l() else l()` |
| in a class's function: `K = *{ @run = (n Integer) -> { return if (n == 0) pair() else other() } }` |

Want: each replies its branch's values (a value that is a call passes its tuple on,
notes/every-name-is-typed-2026-12-08.md), as `one-answer-to-what-a-call-replies` asks; never a
form that compiles and fails at run time. Runtime tests on every target.
