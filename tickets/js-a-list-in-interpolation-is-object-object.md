---
created: 2026-12-17
---
# Fix: JS: a List in `"#{…}"` is `[object Object]`

Found on `a-float-is-written-4e0-and-a-number-keeps-its-kind-in-a-union-slot`; the same on `main`.

Problem:

```brevity
@tlocal = { return "#{[1, 2]}" }
@tlist = (xs List[Integer]) -> "#{xs}"
```

js replies `"[object Object]"` to both (a List held as its cells); erlang and rust `"[1,2]"`. And
a `List[Integer | Float]` of `1, 4e0`: erlang `"[1,4.0]"`, rust `"[1,4e+0]"`, neither its
elements' own Text (`1`, `4.0e+0`).

Expect: a List's Text is the same on every target, with a runtime test on each. What it is is not
decided.

Decide: each element's own Text (`"[1, 4.0e+0]"`?), or a compile error naming a conversion, as a
Blob's is.

## Closed (2026-12-29)

A duplicate, folded into `a-value-that-isn-t-a-scalar-interpolates-differently-on-each-target`, its details with it.
