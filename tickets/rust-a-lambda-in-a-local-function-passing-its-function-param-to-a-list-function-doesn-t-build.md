---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-in-a-local-function-passing-its-function-param-to-a-list-function-doesn-t-build
---
# Rust: a lambda in a local function passing its function param to a List function doesn't build

Follow-up of `a-local-function-s-function-param-passed-to-a-list-function-fails` (accepted
2026-12-19). That branch calls a local function's function param through its value where it's
passed to `List.map` / `filter` / `reduce` / `find`. One step further, a lambda inside the local
function passing the param on:

```brevity
@nested = (n Integer) -> {
  g = (h (Integer) -> (Integer), k Integer) -> {
    inner = (m Integer) -> List.map([m], &h)
    return inner(k)
  }
  return g((x Integer) -> x, n)
}
```

`nested(5)`: js and erlang `[5]`. Rust: `main` refused it at compile ("a map's function has no
value to map to"); with that branch it compiles and cargo fails, E0425, `h` unbound in the
lambda's lifted arm.

## Want

- `[5]` on every target, with a runtime test.

## Done

- rust (src/codegen/rust/expressions.js, a lambda's free names): a reference (`&h`) reads its
  name, as the name does, so a lambda that passes on a name of the function around it (here `g`'s
  function param `h`, given to `List.map`) captures it. It wasn't counted, so the lambda's lifted
  arm read an unbound `h` (E0425).
- `__tests__/functions/local_function_param.test.js`: the ticket's `@nested`, `{ nested: 5 }`
  replying `re: 5, ty: ['%t', 'List', 'Integer']` (a List of one). Green on js, erlang, rust and
  browser, with the List function and lambda tests; the js project green (389 suites).

### Probed

Run on js and rust (a scratch test; `main` 165220cf9 in a scratch worktree).

| shape | `main` rust | branch |
|---|---|---|
| a lambda in a local function passing its function param to `List.map` (the ticket's) | E0425 on `h` | `5`, as js and erlang |
| a lambda in a file function passing its param to `List.filter`, the file function given a lambda capturing a handler param | E0425 on `n` | the same E0425: the arg lambda's capture, filed `rust-a-lambda-arg-to-an-inlined-file-function-doesn-t-capture-its-handler-s-names` |

The capture walk also counts `&g` of a local function (a lambda's own, now captured as a value):
the List function tests (`list_functions`, `list_sort`), the lambda tests and the js project are
green with it.
