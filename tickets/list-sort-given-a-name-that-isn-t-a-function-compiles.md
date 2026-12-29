---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/list-sort-given-a-name-that-isn-t-a-function-compiles
---
# Fix: `List.sort` given a name that isn't a function compiles

Follow-up of `list-sort-given-a-function-by-name-says-the-name-is-not-defined` (accepted
2026-12-20). On `main` (81e3ba5e3) and that branch alike.

Problem:

```brevity
larger = (a Integer, b Integer) -> a > b
@shadowInt = (larger Integer) -> List.sort([2, 1, 3], &larger)
```

This compiles: the param isn't a function, so `settleSortFunctions` (src/parser.js) drops it from
the lookup and `&larger` falls to the file's `larger`. Then `shadowInt` replies
`ex: { shadowInt: 'error' }` on js and erlang, and rust doesn't build
(`no method named larger_param_fn`).

Expect: the param hides the file's function, so it's refused at compile time.

Problem, a second shape, refused with the wrong message:

```brevity
srt = (c Anything, n Integer) -> List.sort([n, n + 1], &c)
@anything = { return srt((x Integer, y Integer) -> x > y, 1) }
```

It's refused as `'c' is not defined`, though `c` is the function's param.

`List.map` refuses the same shapes, with "A reply's value has no type".

## Expect

- A param (or local) of a type that isn't a function, given to `sort` by name, is a compile error
  that says the name isn't a function, never a reach past it to a file's function of that name.
- An `Anything` param given by name: an error that says it isn't known to be a function (not that
  it's undefined), or it's called as a value, whichever the notes settle (settled below: refused). A
  compile-error test for each, and a runtime test for any shape that compiles.

## Decision

2026-12-20, from the type checker's rule (src/typing.js: "A function, `Function`, an actor or
`Anything` is [called]") and sort's need: an `Anything` or `Function` value given to `sort` by
name is refused, since sort takes a key (one param) or a comparator (two) and such a value's
params aren't known. `List.map` refuses the same shapes. A direct call `c(1)` of an `Anything`
param stays as it is.

## Done

- src/parser.js `settleSortFunctions`: a param or a local whose value isn't a function hides a
  function of its name further out. Given to `sort` by name it's refused: "'larger' is an
  Integer, which isn't a function" (a compound type quoted, `'Integer | Text'`), "'k' isn't a
  function" for an untyped local, and for `Anything` or `Function`: "'c' is Anything, so
  'List.sort' can't tell a key from a comparator: type it '(T) -> (K)' or '(T, T) -> (Boolean)'".
- `__tests__/core_types/list_sort.test.js`: a compile-error test for each. The js project green
  (388 suites).

### Probed

Compiled on js, erlang and rust, alike on each, `main` (89d550377) and the branch. The shapes that compile do on both, unchanged; the sort tests run a function param and a local function by name on every target.

| shape | `main` | branch |
|---|---|---|
| an `Integer` param named as a file function (the ticket's) | compiles, reaching the file's | refused, "is an Integer" |
| a union param, `Integer \| Text` | compiles | refused, quoting the type |
| a `Function` param | "'c' is not defined" | refused, can't tell key from comparator |
| an untyped local, `k = 3` | "'k' is not defined" | refused, "isn't a function" |
| the same in a class's function | compiles | refused |
| `Anything` param (the ticket's) | "'c' is not defined" | refused, can't tell key from comparator |
| an `Integer` lambda param inside a function param `c` | "'c' is not defined" | refused, "is an Integer" |
| a function param inside an `Integer` param `c` | ok | ok |
| a local typed `Function`, written as a lambda | ok | ok |
| a file function, a local function | ok | ok |

Found: `&k` of a non-function compiles elsewhere (`h = &k`): filed
`a-reference-to-a-name-that-isn-t-a-function-compiles`.

## Sent back from review (2026-12-20)

The ticket's case is fixed, but the new refusal is false for an untyped name that holds a
function:

```brevity
inc = (a Integer) -> a + 1
@g = (xs List[Integer]) -> {
  h = &inc
  return List.sort(xs, &h)
}
```

| shape | main | branch |
|---|---|---|
| `h = &inc; List.sort(xs, &h)` | "'h' is not defined" | "'h' isn't a function" |
| `h = mk()` (mk replies a function); `h = c` (c a function param) | "not defined" | "'h' isn't a function" |
| `List.map([…], (f) -> List.sort(xs, &f))`, untyped lambda param | "not defined" | "'f' isn't a function" |

`h(x)` and `List.map(xs, &h)` compile on both. Any bind whose value isn't a `Function` literal and
has no `%f` type is recorded as a value.

1. A name is a non-function only where its type is known not to be a function: a `FnRef` value
   takes its target's type; better, settle every name from the typed tree.
2. A runtime test of `h = &inc; List.sort(xs, &h)` on every target.
3. Nits: a local rebinding a file function's name reports "isn't a function" ahead of "Cannot
   re-bind"; a term is shown "a P" here and "a 'P'" in `a-reference-to-a-name-that-isn-t-a-function-compiles`.

### Answered (2026-12-21)

1. **A name is a non-function only where its type is known not to be one.** An untyped local
   takes its value's entry (`entryOf`): a lambda's params, a `FnRef`'s or an identifier's target,
   a call of a function with a reply type written, or a value never a function (a literal, an
   operator's, a list, a construction). Anything else, and an untyped param, isn't known: refused
   "'h' has no function type written, so 'List.sort' can't tell a key from a comparator". Settling
   those from the typed tree is filed: `list-sort-settles-its-function-from-the-typed-tree` (To Do).
2. **Runtime test,** every target: `h = &larger`, `h = mk()` (its reply typed a function), and
   `h = c` (a function param), each sorted by `&h`. Erlang read a bound name raw (`H`, unbound
   beside `H__1`): `genSortByExpr` reads it as an identifier.
3. **Nits:** a local of a file function's name is left to the rebind check ("Cannot re-bind");
   a term is named "a 'P'", a tuple "a tuple", a List "a List", as
   `a-reference-to-a-name-that-isn-t-a-function-compiles` names them.

Rebased onto `main` (af01473c2), clean.

### Probed (2026-12-21)

Compiled with the js target (the parser is shared); the shapes that compile run on every target in
the test. `main` af01473c2.

| shape | main | branch |
|---|---|---|
| the ticket's, an `Integer` param of a file function's name | compiles | refused, "is an Integer" |
| `h = &larger`; in a handler, a class's function, a lambda | "'h' is not defined" | compiles (runs, every target) |
| `h = c`, `c` a function param | "not defined" | compiles (runs) |
| `h = c`, `c` an `Integer` param | "not defined" | refused, "is an Integer" |
| `h = mk()`, `mk`'s reply typed a function | "not defined" | compiles (runs) |
| `h = mk()`, `mk` untyped | "not defined" | refused, "no function type written": filed |
| an untyped lambda param in a `map` | "not defined" | refused, "no function type written": filed |
| `k = 3` / `k = "x" + "y"` | "not defined" | "is an Integer" / "isn't a function" |
| a term param / `Integer \| Text` / `Anything` | "not defined" | "a 'P'" / quoted / can't tell |
| a local rebinding a file function's name | "Cannot re-bind" | "Cannot re-bind" |
| `&nope` | "not defined" | "not defined" |

## Sent back from review (2026-12-22)

The ticket's case is refused, `h = &neg` and `h = mkTyped()` sort, and the erlang bind fix stands.
But the refusal rests on the parser guessing types before the typer runs:

```brevity
larger = (a Integer, b Integer) -> a > b
mk = () -> &larger
@g = {
  h = mk()
  return List.sort([2, 1, 3], &h)
}
```

| shape | main | branch |
|---|---|---|
| `h = mk()` (`mk` untyped), sorted by `&h` | "'h' is not defined" | "'h' has no function type written, so 'List.sort' can't tell a key from a comparator" |
| `h = if (c) &larger else &larger`, sorted | "not defined" | the same refusal |
| the same `h`, called (`h(1, 2)`) or given to `List.map` by name | compiles | compiles |

`settleSortFunctions` (src/parser.js) gains `entryOf`, a `NEVER_FN` table and a scope of its own: a
typer beside `src/typing.js` (the retrospective of 2026-12-22: one rule, decided once, from the
typed tree). "No function type written" is no language rule: `h` is typed, inferred
(notes/every-name-is-typed-2026-12-08.md); the refusal is the parser not seeing it.

Not confirmed (the user, 2026-12-22): a name with no function type written refused by `sort`.

Folded in: `list-sort-settles-its-function-from-the-typed-tree` (Won't Do, into this ticket).

Before readying again:
1. Key or comparator decided after typing, from the name's `ty`; the refusals (not a function,
   `Anything`, `Function`) from the same.
2. `entryOf`, `NEVER_FN` and the parser's scope for sort deleted: a name resolves to its binding in
   the typer.
3. `h = mk()`, the `if` form and an untyped lambda param in `List.map`
   (`(f) -> List.sort([2, 1], &f)` over a `List[(Integer, Integer) -> (Boolean)]`) compile and sort,
   runtime tests on every target.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). The param is refused by its type ("'larger' is an Integer, which isn't a function"), `Anything` and `Function` as decided. The parser's guess at types is gone, and each shape of the last review sorts on js, erlang and rust: `h = &larger`, `h = mk()`, the `if` form, a function param, and an untyped lambda param in `List.map`.
