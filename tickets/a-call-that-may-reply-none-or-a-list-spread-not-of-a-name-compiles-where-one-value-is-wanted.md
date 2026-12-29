---
created: 2026-12-29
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
