---
created: 2026-12-29
---
# Fix: rust: a function param passed on by reference to another function doesn't build

From the review of `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`
(2026-12-29). The same on `main` (65bd5e8d3) and that branch.

```brevity
one = (x Integer) -> x + 1
run1 = (f (Integer) -> (Integer), a Integer) -> f(a)
twice = (f (Integer) -> (Integer), a Integer) -> {
  x Integer = run1(&f, a)
  y Integer = run1(&f, x)
  return y
}
@t = { x Integer = twice(&one, 1); return x }
```

js and erlang reply `re: 3, ty: 'Integer'`. Rust's build fails:
`error[E0599]: no method named 'f_fn' found for mutable reference '&mut Actor'`: `&f`, a param
holding a function value, is called as an own function `f`.

Expect: `3` on rust, with a runtime test on every target. Given a lambda in place of `&one`, and
from a class's function, the same.

## Closed (2026-12-29)

Merged into `a-call-through-a-function-param-reaches-another-name-than-the-param-s`.
