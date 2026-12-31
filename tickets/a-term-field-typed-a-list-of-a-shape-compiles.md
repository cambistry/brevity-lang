---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-term-field-typed-a-list-of-a-shape-compiles
---
# Fix: a term field typed a List of a shape compiles

Problem:

```brevity
term Q(xs: List[(Integer, Integer)])
```

compiles on js, erlang and rust: `checkListElements` walks only `ast.actors`, so a term's field is
never checked. A List's element is one value; `List[(…)]` on a param, a cell or a return type is
already refused, "takes elements of 2 values".

Expect: the same refusal for a term's field.

## Done

On `t/a-send-is-checked-against-its-shape`, commit fa40d5aca.

- `src/validate.js` `checkListElements` walks the file's terms (`ast.types`) as well as its actors, and reads a
  field's type (`paramTypeEnc`) with the other written types.
- Tests: `front/core_types/list_validation`, a named and a positional field.

### Probed

| Source | Before (71db049c5) | After |
|---|---|---|
| `term Q(xs: List[(Integer, Integer)])` | compiles | `'List[(Integer, Integer)]' takes elements of 2 values, and a List's element is one value` |
| `term Q(List[(Integer, k: Text)])` | compiles | `'List[(Integer, k: Text)]' takes elements of 2 values, …` |
| `term Q(xs: List[Integer])`, `Q(xs: [1])` | — | compiles |

Front 6010, js 5106 passed.
