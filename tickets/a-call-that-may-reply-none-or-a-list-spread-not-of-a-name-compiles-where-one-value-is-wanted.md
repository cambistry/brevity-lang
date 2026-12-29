---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-that-may-reply-none-or-a-list-spread-not-of-a-name-compiles-where-one-value-is-wanted
---
# Fix: a call that may reply none, or a List's spread not of a name, compiles where one value is wanted

Left by the review of `a-place-for-one-value-takes-several-or-none` (2026-12-29), whose items 1 and 3
reach these places and didn't.

Problem: each of these compiles, on `main` and on `t/the-compiler-refuses-what-doesn-t-fit` (run on js and
erlang):

```brevity
term T(xs: List[Integer])
@lit = { return ...[1, 2] }                                   \ replies the List
@fld = { t = T(xs: [3, 4]); return ...t.xs }                  \ replies the List; `...xs[0]` too

f = (c Boolean) -> { if (c) { return 5 } }
@app = (c Boolean) -> { return List.append([1], f(c)) }      \ given false: re [1, []], tagged a List of Integers
@decl = (c Boolean) : Integer -> f(c)                        \ given false: ex "'v': the destructure got 0 values for 1"
@coal = (c Boolean) -> { return [f(c) ?? 1] }                \ given false: ex on js, `error` on erlang

Box = () -> *{ n *Integer = 0 }
b = Box()
@set! = (c Boolean) -> { b.n <- f(c) }                       \ a cell's own `n <- f(c)` is refused
```

## Expect

1. **A lone spread of a List or a Map is refused whatever gives it** (a literal, a field read, an element
   read), as `return ...xs` is (src/as_check.js `checkSpreadable`, which the branch reaches only for a name).
   A call's lone spread stays a forward.
2. **A call that may reply none is refused wherever one value is wanted**, in the words the branch gives
   ("'f()' may reply no value, and this takes one value"): a declared reply of one value, a built-in's arg,
   an operand (`??` included), a field set. Ask what else the branch's list of places leaves out.

Tests: a `front` test of each refusal.

## Done

On `t/the-compiler-refuses-what-doesn-t-fit`, its own commit.

1. A lone reply spread of anything but a call is judged by `checkSpreadable` (src/as_check.js): a List
   written, a field read, an element read (`...xss[0]`, `...t.xss[0]`). A subscript lowered to
   `List.at`/`Map.get` is marked `subscript`, so messages show it as written (`flags[i]`, which
   `boolean_conditions.front.test.js` now expects in place of `List.at(…)`).
2. A call that may reply none is refused, as "'f()' may reply no value, and this takes one value",
   in every place found: a declared reply of one value (by return, as the value, a lambda's, a
   forward `...f(c)`; `Integer?` too, since none isn't null), an operand (arithmetic, comparison,
   negation, `??`'s either side), an `if` value's branch, a condition (`if`, `repeat while`, `and`,
   `or`, `not`: checkConditions refuses it as such before its type), a built-in's arg (a List
   function's in checkListMethodArgs, before its type; Text, Math, Map, Blob in the walk), a
   subscript's key, an `over`'s List, a `reduce`'s List and start, another actor's field set
   (`b.n <- f(c)`), an untyped bind, and a value claimed one type in place (`f(c) as Integer`, a
   bind's or a reply's), which on `main` ran and failed ("'v': the destructure got 0 values for 1",
   js and erlang). A declared `Integer | ()` reply, `return f(c)` and `return ...f(c)` stand.

Left: `return 1, ...[2]` is refused naming the hidden `__spread1`, the path
`a-call-s-list-spread-beside-a-value-is-refused-by-a-hidden-name` (Inbox) covers for a call.

### Probed

Compiled on js, erlang and rust, `main` (6d09ade4a) beside the branch; the three targets agreed on every
shape. Ran js and erlang where it compiles on both (`f(c) as Integer`, before its fix). `f` replies 5 or
none; `l` a List or none; `h` true or none.

| Shape | main | branch |
|---|---|---|
| `return ...[1, 2]`, `-> ...[1, 2]`, `{ ...[1, 2] }` | compiles | refused, `'...[…]' spreads a List` |
| `return ...t.xs`, a class's handler too | compiles | refused, `'...t.xs'` |
| `return ...xss[0]`, `...t.xss[0]` | compiles | refused, `'...xss[0]'`, `'...t.xss[0]'` |
| `return ...t.xs[0]` (an Integer or null) | compiles | compiles |
| `return ...mk()` (a List), `return ...f(c)`, `return f(c)` | compiles | compiles |
| `: Integer -> f(c)`, `{ return f(c) }`, `{ return ...f(c) }`, `: Integer?`, a lambda's | compiles | refused, may reply no value |
| `: Integer \| () -> f(c)` | compiles | compiles |
| `List.append([1], f(c))`, `Math.abs(f(c))`, `xs[f(c)]`, `m[f(c)]` | compiles, or another message | refused, may reply no value |
| `f(c) + 1`, `-f(c)`, `f(c) == 5`, `c or f(c) == 5`, `[f(c) ?? 1]`, `1 ?? f(c)` | compiles, or another message | refused, may reply no value |
| `if (c) f(c) else 1` as the reply | refused, "gives several values" | refused, may reply no value |
| `if (h(c))`, `repeat while h(c)`, `c and h(c)`, `!h(c)` | refused, "is 'Boolean \| ()'" | refused, may reply no value |
| `x = f(c)` | refused, "needs a type" | refused, may reply no value |
| `b.n <- f(c)`, a file cell's `n <- f(c)` | compiles | refused, may reply no value |
| `return f(c) as Integer`, `x = f(c) as Integer`, `-> f(c) as Integer`, `v: f(c) as Integer` | compiles; given false, ex on js and erlang | refused, may reply no value |
| `f(c) as Integer \| ()`, `g(c) as Integer` (g always replies) | compiles | compiles |
| `over(l(c)) …`, `reduce(0, l(c)) …` | internal error | refused, may reply no value |
| `reduce(f(c), xs) …` | compiles | refused, may reply no value |
| `k.m(f(c))` (another actor's handler) | refused, "gives several values" | refused, may reply no value |
| A class's handler: `f(c) + 1`, `[f(c)]` | refused, "requires a type annotation"; compiles | refused, may reply no value |

Not probed: a Map's spread written in place (no Map literal parses in a reply's spread); a send's
arg through a dependency.
