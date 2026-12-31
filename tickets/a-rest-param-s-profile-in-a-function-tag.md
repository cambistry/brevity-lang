---
created: 2026-12-16
---
# Fix: a rest param's profile in a function's tag shows as one arg of `Anything`

Follow-up of `overloads-are-tuples-b-the-semantics`.

Problem: an overload's `%f` tag carries each clause's profile, but a clause with a rest param,
`else` among them (`(..._)`), shows as one arg of `Anything`:

```brevity
k = (0 -> "zero", else -> "other")
@ref = () -> &k
```

replies `ty: ['%f', { args: ['Integer'], re: ['Text'], writes: false }, { args: ['Anything'], re: ['Text'], writes: false }]`,
though `else` takes any args, of any number, or none. A call through the value, typed by the
first profile its args fit, reads it so too: `h = &k; h(true, 1)` fits no profile, and its type is
every clause's reply joined. A direct call (`k(true, 1)`) knows the rest and types right.

Expect: the tag and the function's type say a rest takes any args, of any number, or none. How they
say it is not decided.

## Work

- Decide how a signature form says "the args past these, any number" (`notes/opre-tagged-forms-2026-11-24.md`).
- The tag, the typer's function type and a service document carry it.

## Rechecked (2026-12-29, `main` 6e6837d42)

`main` the same on every target. How a signature says "the args past these, any number" is not decided, so
it's kept out of its group's merged tickets for them not to wait on it.

## Done

On `t/a-dynamic-value-is-read-by-what-it-is`, this child's commit.

**How a signature says "any args, of any number, or none":** a run, `['%many', 'Anything']`, the
entry list's variadic form notes/wire-tagged-forms-2026-11-24.md names ("would need its own tag
(`["%many", "Text"]`), when something has one") and src/type_enc.js reads (`isRun`). Since
notes/rest-param-takes-its-type-2026-12-23.md only an `else` clause has a rest, so it is always a
run of `Anything`. Taken as the default; a decision against it changes one constant
(src/fn_forms.js `REST`).

1. **The tag and the document:** a rest's entry in `args` is the run (src/fn_forms.js
   `fnSignatureForm`; a service document's signatures are the same form, `sigTy`).
2. **The typer's function type** has it too (src/typing.js `paramsShape`), and a call through the
   value fits a profile with a run by the args past the slots before it, any number, each of its
   type (`fitsArgs`). `h = &k; h("a", 1)` and `h()` type by `else`'s reply alone.

```
k = (0 -> 0, else -> 1)
@ref = () -> &k     ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false },
                           { args: [['%many', 'Anything']], re: ['Integer'], writes: false }]
```

Tests: `__tests__/functions/else_clause_profile.test.js`, every target; `front`:
`functions/function_types.front.test.js`, "an else clause's profile"; the `else` profiles in
`functions/lambda_value.test.js`, `cam/instance_function_values.test.js` and
`front/addresses/fn_arms.front.test.js` (`(...Anything)`).

Found: a value-head clause's reply in the tag is a bare union, `re: ['%or', 'Text', 'Integer']`,
on `main` too: filed `fix-a-value-head-clause-s-reply-in-a-function-tag-is-a-bare-union` in
Exterminate.

## Sent back from review (2026-12-30)

Reviewed at 823f7bc2a. The tag is right on all three targets (a file function, a lambda overload,
two-slot clauses plus `else`, an instance's value), and so are calls through the value with 0–3
args and named args. The service document isn't:

```brevity
@over = (0 -> "zero", else -> "n")
```

`extract(src).interface.service.public.over`, branch and `main` alike:
`[{ args: ['Integer'], re: ['Text'], writes: false }, { args: ['Anything'], re: ['Text'], writes: false }]`.
The Done section's claim that the document is the same form (`sigTy`) doesn't hold for `extract`'s
interface.

1. The service document's `else` signature carries `['%many', 'Anything']`, with a `front` test.

## Done again (2026-12-31)

A fixup of this child's commit on `t/a-dynamic-value-is-read-by-what-it-is` (211ca6616).

1. **The service document's `else` signature carries the run.** `shapeParam` (src/service_shape.js) writes a
   rest param as `['%many', 'Anything']`, positional, as the function's own type has it (`REST`,
   src/fn_forms.js fnSignatureForm), so `extract`'s interface and the tag agree. Front test in
   `function_types.front.test.js`: `@over = (0 -> "zero", else -> "n")`'s document.
2. **The js project's mutation test** (`__tests__/syntax/mutation.test.js`, seed 1) drew, with this branch's
   tests in its corpus, a mutant `main` holds too: a trailing comma deleted from a clause list
   (list_separators.front.test.js's `sign`), the same tree. Inserting a trailing comma was an accepted
   equivalence and deleting one wasn't; it is now ("a trailing comma is optional").

### Probed

| What | Result |
|---|---|
| `extract('@over = (0 -> "zero", else -> "n")').interface.service.public.over` | `[{ args: ['Integer'], re: ['Text'], writes: false }, { args: [['%many', 'Anything']], re: ['Text'], writes: false }]` (`args: ['Anything']` before) |
| mutation test on `main` ff750b37c / on the branch before / after | passes / one unaccepted (the comma) / passes |
| front, js project | 6035 passed; js 5136 + the mutation test |
