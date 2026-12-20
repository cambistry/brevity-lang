---
created: 2026-12-20
---
# `List.sort` given a name that isn't a function compiles

Follow-up of `list-sort-given-a-function-by-name-says-the-name-is-not-defined` (accepted
2026-12-20). On `main` (81e3ba5e3) and that branch alike.

```brevity
larger = (a Integer, b Integer) -> a > b
@shadowInt = (larger Integer) -> List.sort([2, 1, 3], &larger)
```

Compiles: the param isn't a function, so `settleSortFunctions` (src/parser.js) drops it from the
lookup and `&larger` falls to the file's `larger`. Then `shadowInt` replies
`ex: { shadowInt: 'error' }` on js and erlang, and rust doesn't build (`no method named
larger_param_fn`). The param hides the file's function: it should be refused at compile time.

```brevity
srt = (c Anything, n Integer) -> List.sort([n, n + 1], &c)
@anything = { return srt((x Integer, y Integer) -> x > y, 1) }
```

Refused as `'c' is not defined`, though `c` is the function's param.

`List.map` refuses the same shapes, with "A reply's value has no type".

## Want

- A param (or local) of a type that isn't a function, given to `sort` by name, is a compile error
  that says the name isn't a function, never a reach past it to a file's function of that name.
- An `Anything` param given by name: an error that says it isn't known to be a function (not that
  it's undefined), or it's called as a value, whichever the notes settle. A compile-error test for
  each, and a runtime test for any shape that compiles.
