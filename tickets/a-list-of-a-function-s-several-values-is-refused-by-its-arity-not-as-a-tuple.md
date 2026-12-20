---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-list-of-a-function-s-several-values-is-refused-by-its-arity-not-as-a-tuple
---
# A List of a function's several values is refused by its arity, not as a tuple

Follow-up of `rust-a-map-whose-lambda-s-value-is-a-tuple-bound-in-it-is-refused` (accepted
2026-12-19). That branch refuses a List built from a function's reply of several values, on
every target, in `checkListElements` (src/validate.js), resting on
`opre-op-args-bracketed-re-collapsed-2026-12-11.md`'s "A List's elements are values, never
tuples":

```brevity
@f = (cs List[Text]) -> List.map(cs, (c Text) -> (c, k: 2))
\ a List's elements are values, never a tuple
```

`notes/tuple-is-the-supertype-of-terms-2026-12-19.md` (the user) makes `Tuple` the supertype of
every term, so "never a tuple" is wrong as stated: `List.map(cs, (c Text) -> P(c, k: 2))`, a List
of a term, builds. A bare literal is no held value (only `Tuple(…)` builds one), so the refusal
stands; its reason is that an element is one value.

## Want

- The message names the arity: e.g. "'(c Text) -> (c, k: 2)' replies 2 values, and a List's
  element is one value", as the bind's arity error does ("'pair()' replies 2 values, and a bind
  takes one").
- The check's comment and the test's describe rest on the 2026-12-19 note.
- A test that a List of a term (`List.map(cs, (c Text) -> P(c, k: 2))`) builds and replies, every
  target.
- Not here: a named field written and not received (`t = (c, k: 2)`), `Tuple(…)`, and the note's
  open items.

## Done

- src/validate.js `checkListElements`: each refusal says what it refused and how many values,
  resting on the 2026-12-19 note ("a List's element is one value"):
  - `the List function's function replies 2 values, and a List's element is one value`
    (`'w' replies …` for one given by name);
  - `a tuple written in a List is 2 values, …` (`… is a named value, and a List's element is one
    value, unnamed`; `… is no value, …` for `()`);
  - `'t' holds 2 values, …` (a name holding one);
  - `'List[(Integer, k: Text)]' takes elements of 2 values, …` (a type written; one inferred is
    refused where its value is made).
- Tests: `core_types/list_validation.test.js`'s describe rests on the note, each case with its
  message; a runtime describe, `List.map(cs, (c Text) -> P(c, k: 2))` replying a List of `:P`,
  green on js, erlang, rust and browser. `clause_lists`'s `[(), ()]` case and
  `object_put_get`'s comment follow. The js project green (387 suites).

### Probed

Compiled on js, `main` (81e3ba5e3) and the branch: the same sources refused and accepted on both,
only the wording differing.

| shape | `main` | branch |
|---|---|---|
| `xs = [(1, 2)]` | refused | refused, "a tuple written in a List is 2 values" |
| `[[(1, 2)]]` | refused | the same |
| `xs = List.map(cs) (c Text) -> (c, 2)` (inferred bind) | refused | refused at the List function |
| a function whose value is that map | refused | the same |
| a return type `: (List[(Text, Integer)])` | refused | refused, by its type |
| a cell `xs *List[(Integer, Integer)]` | refused | the same |
| `List.find` / `List.filter` given a tuple | the condition error | the same |
| a param typed `(Integer, Integer)` put in a List | the shape-param error | the same |
| `[P("a", k: 2)]`, a held `P` twice, `List.map` to `P` | build | build; the map run on every target |

Not probed: a reduce (`List.reduce` isn't a List function here), the deferred path.

## Sent back from review (2026-12-20)

A regression: a List literal holding a call of several values compiles, where `main` refuses it.

```brevity
pair = () -> (1, 2)
@go = { xs = [pair()]; return xs }
@typed = { xs List[Integer] = [pair()]; return xs }
```

| shape | `main` (81e3ba5e3) | branch |
|---|---|---|
| `xs = [pair()]` | refused, "a List's elements are values, never a tuple" | compiles; js `ex: { go: "'_': the destructure got 2 values for 1" }`, erlang the same for `'xs'` |
| `xs List[Integer] = [pair()]` | refused | compiles; the same at runtime |

`checkListElements` narrowed `main`'s `ofTuples(node.ty)` (any node whose type is a List of
tuples) to `node.fn && ofTuples(node.ty)` (a List function's), so a literal's element that is a
call is no longer refused.

Decision (the user, 2026-12-20): Open 1 of `notes/tuple-is-the-supertype-of-terms-2026-12-19.md`
is confirmed as refused: a map whose function replies a literal tuple builds no `List[Tuple]` (the
literal is no `Tuple(…)`). The branch's refusals and their reason ("a List's element is one
value") stand.

Before readying again:

1. Refuse a List element that is a call of several values, typed List or not, as `main` does, in
   the new wording ("'pair()' replies 2 values, and a List's element is one value").
2. A compile-error test for each of the two shapes above.
3. Probe the general path again: a call of several values as an element at file level, in a
   class's function, in a lambda, nested (`[[pair()]]`), and spread (`[...pair()]`, if it's a
   form).

### Answered (2026-12-20)

1. src/validate.js `checkListElements`: an element of a List literal whose type is a shape of
   several values (a named one included) is refused, by the shape the typed tree gives it:
   "'pair()' replies 2 values, and a List's element is one value"; an instance's call by its
   name (`'k.two()'`).
2. `__tests__/core_types/list_validation.test.js`: the two shapes above, and an instance's call.
3. Probed, compiled on js, erlang and rust alike (`main` 89d550377, the branch):

| shape | `main` | branch |
|---|---|---|
| `xs = [pair()]` | refused, "never a tuple" | refused, "'pair()' replies 2 values" |
| `xs List[Integer] = [pair()]` | refused | refused |
| `[one(), pair()]` | compiles | refused |
| `[named()]` (`(a: 1)`) | refused | refused, "replies a named value … unnamed" |
| at file level, in a class's function, in a lambda | refused | refused |
| nested, `[[pair()]]` | refused | refused |
| `return [pair()]`, `len([pair()])` | refused | refused |
| `[k.two()]`, an instance's | refused | refused, "'k.two()' replies 2 values" |
| `[...pair()]` | not a form ("'...…' reads a value's fields as a bind…") | the same |
| `[one(), 2]` | ok | ok |
