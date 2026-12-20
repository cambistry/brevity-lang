---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/list-sort-given-a-function-by-name-says-the-name-is-not-defined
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

## Done

- src/parser.js `settleSortFunctions`: a reference's function is found by scope, the nearest of
  its name: a param of a function type (counted by its type's values), a local function of an
  enclosing body, else the file's. `'nope' is not defined` stands for a name none has.
- Sort's codegen calls a function value as map's does (`a-local-function-s-function-param-passed-to-a-list-function-fails`):
  erlang through `erlCallValue`; rust inlines a local function by its node and calls a function
  param's value through `callFnCode`, the file's own functions staying method calls.
- `__tests__/core_types/list_sort.test.js`: `byParam` (`sorted(…, 4)` → `[4, 5]`), `byLocal` (a
  local key function), and two compile errors (a param of three values; an unknown name). Green
  on js, erlang, rust and browser; the js project green (387 suites).

### Probed

`main` c9632018f and the branch; every shape run on js, erlang and rust.

| shape | `main` | branch |
|---|---|---|
| a comparator param (`sorted(c, n)`, the ticket's) | `'c' is not defined`, every target | `[4, 5]` |
| a local key function (`&size`) | not probed alone (the script failed on `'c'`); rust `size_fn` not found with the parse fix alone | `["a", "cc", "bbb"]` |
| a key function param (`keyed(k, xs)`) | `'k' is not defined` | `["a", "cc", "bbb"]` |
| a local function capturing a handler's param (`w = x * n`) | as above | `[3, 2, 1]` |
| a class's function's local comparator | as above | `[3, 2, 1]` |
| a lambda's own local function (`f = () -> { g = …; List.sort(…, &g) }`) | as above | js, erlang `["a", "ccc"]`; rust E0425, `g` unbound: `List.map` the same on `main`, filed `rust-a-lambda-s-local-function-given-by-reference-to-a-list-function-doesn-t-build` |

Not probed: a reference given in a guard's branch, the deferred (`-->`) path.
