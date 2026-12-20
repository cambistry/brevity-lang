---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-s-local-function-given-by-reference-to-a-list-function-doesn-t-build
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

## Done

- rust (src/codegen/rust/statements.js, the inliner of a local function's call): a function the
  inlined body binds is inlined at its calls only when each is a statement's whole value; a
  reference to it (`&g`) didn't count as a use, so a function only referenced (0 calls of 0) was
  taken for one inlined, its binding skipped, and `&g` read an unbound `g` (E0425). A reference
  counts, so it stays a function value.
- Tests: `__tests__/core_types/list_functions.test.js` ("map by a lambda's local function, by its
  name", `[3, 1]`) and `__tests__/core_types/list_sort.test.js` (the sort, `["a", "ccc"]`). Green
  on js, erlang, rust and browser; the js project green (389 suites).

### Probed

Run on js, erlang and rust (a scratch test; `main` 165220cf9 in a scratch worktree, rust only).

| shape, in a lambda's body | `main` rust | branch js, erlang, rust |
|---|---|---|
| `List.map(["ccc", "a"], &g)` (the ticket's) | E0425 | `[3, 1]` |
| `List.sort([…], &g)` | E0425 | `["a", "ccc"]` |
| `List.filter([1, 2, 3], &g)` | E0425 | `[2, 3]` |
| `g` called (`k Integer = g(4)`) and referenced | E0425 | `[2, 16]` |
| in a local function with a param, `g` reading it | E0425 | `[11, 12]` |

Not fixed here: `rust-a-lambda-in-a-local-function-passing-its-function-param-to-a-list-function-doesn-t-build`
(its function *param* passed on, `&h`), still E0425 on `h` on this branch; js and erlang reply
`[5]` (`re: 5`, a List of one).
