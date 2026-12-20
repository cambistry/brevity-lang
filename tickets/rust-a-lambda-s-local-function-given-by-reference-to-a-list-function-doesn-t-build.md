---
created: 2026-12-20
---
# Fix: rust: a lambda's local function given by reference to a List function doesn't build

Found probing `list-sort-given-a-function-by-name-says-the-name-is-not-defined` (2026-12-20). Kin
of `rust-a-lambda-in-a-local-function-passing-its-function-param-to-a-list-function-doesn-t-build`
(the same E0425 in a lambda's lifted arm, there for a param passed on).

```brevity
@d = {
  f = () -> {
    g = (t Text) -> Text.size(t)
    v List[Integer] = List.map(["ccc", "a"], &g)
    return v
  }
  return f()
}
```

Problem: js and erlang reply `[3, 1]`. Rust doesn't build (`main` c9632018f): E0425, `g` not found
in this scope. `List.sort(["ccc", "a"], &g)` in the same place fails the same way on that branch,
which settles `&g` for sort everywhere else.

Expected: `[3, 1]` on every target (and `["a", "ccc"]` for the sort), with a runtime test of each.
