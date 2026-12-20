---
created: 2026-12-19
---
# `List.sort` given a function by name says the name isn't defined

Found working `a-local-function-s-function-param-passed-to-a-list-function-fails` (2026-12-19), on
`main` (a87d98fb), every target.

```brevity
sorted = (c (Integer, Integer) -> (Boolean), n Integer) -> List.sort([n + 1, n], &c)
```

Refused: `'c' is not defined`, though `c` is the function's param. Written after the call
(`List.sort([n + 1, n]) &c`): `Expected a line break or ';' after a statement, got AMPERSAND_IDENT`.
`List.map`, `List.filter`, `List.find` and `reduce` all take a function by name (`&h`), a param's
included. The docs give `List.sort(list) fn`, a lambda written after the call.

## Want

- `List.sort` takes a function by name, a key's or a comparator's, as the other List functions
  do: `sorted((x Integer, y Integer) -> x < y, 4)` replies `[4, 5]` on every target.
- Else, if sort takes only a lambda written in place, an error that says so, not that a defined
  name isn't.

## Blocked

Waits on `a-local-function-s-function-param-passed-to-a-list-function-fails` landing (Accepted,
not on `main`): its codegen calls a function param through its value where it's given to a List
function. On `main`, `List.map([n], &c)` of a param `c` replies `ex: error` on js and erlang and
doesn't build on rust (`c_fn`), and sort goes the same way (js: the same `genLambdaAwareFnArg`).

Done (`t/<slug>`, WIP commit): the parse. `settleSortFunctions` (src/parser.js) finds a
reference's function by scope, the nearest of its name: a param of a function type (counted by
its type's values), a local function of an enclosing body, else the file's. `'nope' is not
defined` stands for a name none has. Tests in `__tests__/core_types/list_sort.test.js`: `byParam`
(the ticket's `sorted(…, 4)` → `[4, 5]`), `byLocal` (a local key function), and two compile
errors (a param of three values; an unknown name). The compile errors pass; the runtime case
fails on every target until the parent lands (rust: `c_fn`, `size_fn` not found).
Next: once it lands, rebase onto `main`, run the test on every target (rust's sort path may need
its own change), self-review, ready.
