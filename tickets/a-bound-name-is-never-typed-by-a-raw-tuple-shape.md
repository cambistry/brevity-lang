---
created: 2026-12-16
---
# A bound name is never typed by a raw tuple shape

Design: `notes/a-tuple-shape-types-only-a-function-2026-12-16.md` (the user, 2026-12-16),
superseding "Shapes are types" in `tuple-is-a-form-2026-12-07.md`. Found reviewing
`overloads-are-tuples-a-the-paren-syntax`.

A tuple shape types a function, its args and its reply (`(a Integer, k: Integer) -> …`,
`: (Text, Integer)`), never a bound name. Today each of these compiles:

```brevity
sum = (o (Integer, Integer)) -> {
  a, b = o
  return a + b
}
o (Integer, Integer) = (n, n + 1)
c (Integer, k: Integer) | null = if (n > 0) (n, k: 1) else null
```

Wanted: each refused, a param, a local and a union member alike, positional or named. A tuple a
name holds takes a formal type:

```brevity
term Pair(Integer, Integer)
sum = (o Pair) -> { … }
```

Unchanged: an untyped bind of a tuple (`o = (n, a: "x")`, then `o.a`), which is how a function is
overloaded (`fn = (f, g)`); composite types (`Integer | Text`, `List[Text]`, `Text?`).

## Work

- A compile error where a raw shape is a param's, a local's or a union member's type, naming the
  rule and the `term` way.
- The tests that type a name by a shape, migrated to a `term` or to separate params: on `main`,
  `__tests__/core_types/tuple_parens.test.js` (`sum`, `named`, `@bound`, `@chosen`, `@read`'s
  `p`), `destructure/object_values`, `functions/return_object`, `core_types/object_arg_wire`,
  `functions/bang`, `functions/public`, `functions/body_arrow`, and in `types/`
  `reply_shapes.js`, `opre_type_encoding`, `lambda_param_inference`, `typing_pass`. Also the
  board (`kanban/bv`) and the docs (`LANGUAGE_OVERVIEW.md`, `LANGUAGE_FEATURES.md`) if they use
  it.
- Tests: each refused form a compile error, one source per case; the untyped bind and a `term`
  param still run.
- Clears `a-tuple-alone-in-a-call-s-parens-is-its-args`'s one collision (`sum((n, 2))`).

## Decided in building it (defaults; the user may overturn)

- **`x = f() as (Integer, Integer)` stands,** in a body and at file level: the shape shapes the
  call's reply, which a shape may do, and the name takes it. `notes/every-name-is-typed-2026-12-08.md`
  gives it as the way to bind several values as one ("A bind of several values as one is a tuple"),
  and an untyped bind of a call of several values is still refused ("'x' needs a type"). The
  2026-12-16 note doesn't name `as`; this keeps both decisions. To go in the note when it's
  committed (it is the user's, uncommitted on `main`).
- **A one-slot unnamed shape is its slot,** `(o (Integer | Text))`: `(x)` is `x`.
- **A List of shapes** (`List[(Integer, Integer)]`) was already refused ("a List's elements are
  values, never a tuple"); the overview's example of it was wrong and is gone.
- **A function type's unnamed arg slot** (`put ((Integer, k: Text)) -> ()`) isn't a bound name:
  left as it is, filed `a-function-type-s-arg-typed-by-a-tuple-shape` (To Do).

## Done

- **The refusal** (src/parser_types.js, as each type is encoded): a name's type that is a shape
  of more than one slot or a named one, alone, in a union, or under a cell: a param (handler, file
  function, class function, lambda), a local, a file-level constant or cell, an interface's named
  param. "'o (Integer, Integer)': a name isn't typed by a tuple shape, which types a function's
  args and reply; a tuple it holds takes a type of its own, 'term Pair(Integer, Integer)'".
  validate.js's `refuseShapeCells` ("a tuple has no address") could no longer be reached: removed.
- **A gap `main` had, fixed:** a tuple's slots after the first took only a name, a number or a
  string, so the untyped bind this rule points to failed, `o = (n, n + 1)` ("Expected ',' between
  elements"). Any value stands in each slot (src/parser.js, `parseRHSObjectElem`). A stray token
  is still an error where it's met (`tokens_accounted`'s message is the expression parser's).
- **Tests migrated:** `tuple_parens` (to `term Pair`, `term Keyed`, untyped binds; its
  shape-param describe is the refusals, one source each, and a term is nominal), `object_arg_wire`
  and `object_names` (term values on the wire: `ty: ':Trio'`, `ty: [':Tagged', 'Integer']`),
  `tuple_spread`, `tuple_wire_tag`, `object_reply_built`, `structure_literal` (typed duplicates
  dropped), `object_reply_named`, `named_returns`, `forwarded_reply`, `implicit_return`,
  `lineal_form`, `return_object`, `object_values` (to `as`, or untyped; its param cases dropped),
  `generated_names`, `syntax/names`, `type_union` (a shape in a union refused), `object_put_get`.
  `tuple_spread`'s "a spread in an argument" has no form until
  `a-tuple-alone-in-a-call-s-parens-is-its-args`: written onto that ticket. The ticket's other
  files (`bang`, `public`, `body_arrow`, `types/reply_shapes.js`, `opre_type_encoding`,
  `lambda_param_inference`, `typing_pass`) shape only function types and replies: unchanged.
  The board and LANGUAGE_FEATURES.md use none; LANGUAGE_OVERVIEW.md's tuple section says the rule.
- **Kept:** the `shapeEnc` handling (src/shape_holds.js) still serves `as` binds, so it stays.

### Probed

Compiled on js, erlang and rust, `main` (fd4bbbbf) beside the branch; alike on all three.

| Shape | main | branch |
|---|---|---|
| handler param `(o (Integer, Integer))` | OK | refused |
| file function param `(o (k: Integer))` | OK | refused |
| class function param `(o (Integer, k: Integer))` | OK | refused |
| lambda param in a body | OK | refused |
| local `o (Integer, Integer) = (n, n + 1)` | OK | refused |
| local named `o (k: Integer) = (k: n)` | OK | refused |
| union member `o (Integer, k: Integer) \| null` | OK | refused |
| file constant `o (Integer, Integer) = (1, 2)` | OK | refused |
| file cell `o *(Integer, Integer)` | "a tuple has no address" | refused |
| interface named param `take (o: (Integer, Integer))` | OK | refused |
| one slot `(o (Integer \| Text))` | OK | OK |
| `x = two() as (Integer, Integer)`, body | OK | OK |
| `x = two() as (Integer, Integer)`, file level | OK | OK |
| `term Pair` param, `sum(Pair(n, 2))` | OK | OK |
| reply shape `: (Integer, k: Integer)` | OK | OK |
| untyped `o = (n, n + 1, k: n * 2)` | parse error | OK |
| `List[(Integer, Integer)]` | refused | refused |

Run (the migrated runtime tests, js, before the suite): the term params, the untyped tuple binds
(`@bound` replies 454 for 4), the `as` binds and the term values on the wire. Not probed: a
function type's unnamed arg slot (filed above).
