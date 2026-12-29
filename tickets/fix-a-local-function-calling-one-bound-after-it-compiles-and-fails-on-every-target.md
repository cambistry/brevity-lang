---
created: 2026-12-29
---
# Fix: a local function calling one bound after it compiles, and fails on every target

Found reviewing `rust-fails-two-of-the-reply-shape-tests` (2026-12-29). The same on `main`
(ae2b71d6e).

Problem: the front end accepts a local function that calls another bound after it, and every target
then fails: js at run time, erlang and rust at build.

```brevity
@mutual = (n Integer) -> {
  ev = (k Integer) -> {
    if k <= 0 { return (1, 0) }
    a Integer, b Integer = od(k - 1)
    return (b, a)
  }
  od = (k Integer) -> {
    if k <= 0 { return (0, 1) }
    a Integer, b Integer = ev(k - 1)
    return (b, a)
  }
  x, y = ev(n)
  return (x, y)
}
```

| `op: { mutual: 3 }` | js | erlang | rust |
|---|---|---|---|
| | replies `ex: { mutual: 'error' }` | `variable 'Od' is unbound` | ``cannot find value `od` in this scope`` |

Untyped (`a, b = od(k - 1)`), it's refused on every target: "'a' needs a type: nothing gives its
slot one".

Expect: one of these, the user's to decide before code:
- it runs, `re: [1, 0]` (`ev(3)` → `od(2)` → `ev(1)` → `od(0)`), on every target: a body's local functions see each other, as a file's do;
- or the front end refuses it where `od` is met in `ev`, naming `od` as bound after it.
