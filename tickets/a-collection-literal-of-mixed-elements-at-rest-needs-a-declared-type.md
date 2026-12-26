---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-collection-literal-of-mixed-elements-at-rest-needs-a-declared-type
---
# A collection literal of mixed elements should need a declared type at rest

notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is typed". The empty
literal is `braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused`'s.

Today:
- `xs = [1, "a"]` compiles, its element type composed.
- `xs List[Integer | Text] = [1, 2, 3] |> List.append("a")` is refused: `List.append on
  List[Integer]: argument type Text is not compatible with element type Integer`.

Want:
- In transit, a value's type may be composed: each append above gives `List[Integer | Text]`,
  and the declared slot checks it, so that line compiles.
- At rest, a name with no written type refuses a type the compiler composed: `list = [1, "a"]`
  and `ys = List.append(ints, "a")` are refused, naming the composed type to declare.
- A reply with no declared type is at rest: `f = () -> List.append([1], "a")` needs
  `: List[Integer | Text]`.
- Null composes into `?`, no union: `list = [1, null]` is a `List[Integer?]`.
- A union written anywhere passes: `r = g()`, where `g` declares `List[Integer | Text]`.
- `front` tests of each.

## Decisions

- A default, taken in working it: the compiler composes only a List's element: a List literal's
  elements of more than one type, or a put (`append`, `prepend`, `replace`'s new element,
  `concat`) of what the element doesn't hold. An `if` of differing branches, a put of null and
  Map literals are `which-values-besides-a-list-compose-a-type` (To Do).
- A seek (`contains`, `index_of`, `before`, `after`, `replace`'s needle, `starts_with`,
  `ends_with`) puts nothing, so its arg must still fit the element.

## Done

- `src/type_infer.js`: a put that doesn't fit types as the composed List (`composedList`), its
  element the joined type (`joinedType`, each member once). `src/typing.js` joins a literal's
  elements and an `if`'s branches by `joinedType` too: `[u, 1]`, `u` an `Integer | Text`, is a
  `List[Integer | Text]`, not `List[Integer | Text | Integer]`.
- `src/validate.js` `checkListMethodArgs`: a put composes and is no longer refused there.
- `src/composed_types.js` refuses a composed value at rest, naming the type to write:
  `'ys' is bound with no written type to a type the compiler composed, List[Integer | Text]:
  write it, 'ys List[Integer | Text] = …'`; `'f' replies a type the compiler composed, …, with no
  declared reply: declare it, ': List[Integer | Text]'`. It walks the values at rest by
  `src/at_rest.js` `eachAtRest` (follow-up: `the-empty-list-check-walks-the-values-at-rest-by-one-walk`).
- One List-literal type: `inferType` took a literal's first element's type (`[1, "a"]` a
  `List[Integer]`), and `inferExpressionTypeEnc` none for a mixed one. Both read the typer's.
  With that, a written List judges a union element: on `main`, `xs List[Integer] = [1, "a"]` and
  `g([1, "a"])` into a `List[Integer]` compiled. `xs List[Decimal] = [2.5, 1]` is refused now, as
  `[1, 2]` was (`a-list-of-integer-literals-fits-a-list-of-decimal`, Inbox, decides widening).
- Two parser gaps on `main` the ticket's cases met:
  - A lineal body after a generic header reply (`() : List[Integer] -> [1]`, any reply ending in
    `]` or `null`) didn't parse: parseBody guessed the header's end from the token before `->`.
    The header records where it ended (`headerReturnEnd`).
  - A function type inside a List's type was taken for the slot's: `xs List[(Integer) ->
    (Integer) | Integer] = …` was "function signature mismatch", and in a header the inner arrow
    ended the type. A function type has its arrow at its top level (`topLevelArrow`), and a type
    argument's arrow is its own.
- Tests: `__tests__/front/core_types/composed_lists.test.js` (14); `__tests__/core_types/composed_lists.test.js`
  (js, erlang, rust). Tests that held a mixed List at rest write its type (`number_lexeme`,
  `functions_in_lists`, `typing_pass`); `list_validation`'s refused puts are refused at rest.
- Docs: `__tests__/core_types/index.md`, `list_methods.md`.
- Filed: `a-function-in-a-list-of-anything-goes-out-tagged-as-text` (Exterminate), met making
  `functions_in_lists` write its type.

### Probed

Compiled on js, erlang and rust; every row agreed on all three.

| Shape | main | branch |
|---|---|---|
| handler bind `xs = [1, "a"]` | ok | refused |
| file function's bind | ok | refused |
| class function's bind | ok | refused |
| local function's bind | ok | refused |
| `xs = [1, null]` | ok | ok |
| `xs = [1, 2.5]` | ok | refused |
| `ys = List.append(ints, "a")` | refused (append) | refused (at rest) |
| `ys = List.append(ints, 2)` | ok | ok |
| `xs List[Integer \| Text] = [1, 2] \|> List.append("a")` | refused | ok |
| `xs List[Integer] = [1, "a"]` | ok | refused |
| `xs List[Integer] = [1] \|> List.append("a")` | refused (append) | refused (bind) |
| `g([1, "a"])`, `(xs List[Integer])` | ok | refused |
| `g(xs: [1, "a"])`, `(xs: List[Integer \| Text])` | ok | ok |
| `@f = () -> [1, "a"]` | ok | refused |
| `return v: [1, "a"]` | ok | refused |
| guard `if (c) { return [1, "a"] }` | ok | refused |
| `() : List[Integer \| Text] -> [1, "a"]` | parse error | ok |
| `() : List[Integer] -> [1]` | parse error | ok |
| `g = () : List[Integer \| Text] -> List.append([1], "a")` | parse error | ok |
| `r = g()`, `g` declares the union | parse error | ok |
| `ys = List.concat([1], ["a"])` | refused (concat) | refused (at rest) |
| `List.contains([1, 2], "a")` | refused | refused |
| `xs List[(Integer) -> (Integer) \| Integer] = [&f, n]` | refused | ok |
| `x = if (c) 1 else "a"` | ok | ok (the default) |

Run on js, erlang and rust (`__tests__/core_types/composed_lists.test.js`): each put, `concat`
and `replace` into a written slot, a declared reply's List, one held through a call, and
functions in a List of a function type; each value tagged as itself.
