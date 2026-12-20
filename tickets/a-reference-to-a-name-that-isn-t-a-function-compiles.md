---
created: 2026-12-20
---
# Fix: a reference to a name that isn't a function compiles

Found working `list-sort-given-a-name-that-isn-t-a-function-compiles` (2026-12-20), on `main`
(89d550377).

```brevity
@r = (k Integer) -> {
  h = &k
  return 1
}
```

Problem: compiles. `&k` of an `Integer` param is taken as a function reference. A call of it is
refused ("'c' is an Integer, which isn't called", src/typing.js) and `List.sort(…, &k)` is
refused on that branch ("'k' is an Integer, which isn't a function"), but the reference itself
isn't.

Expected: `&` of a name whose value isn't a function (a scalar, a tuple, a List, a term) is a
compile error saying it isn't a function, wherever it's written: bound, passed, replied. A
compile-error test for each.
