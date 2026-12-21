---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-reference-to-a-name-that-isn-t-a-function-compiles
---
# Fix: a reference to a name that isn't a function compiles

Found working `list-sort-given-a-name-that-isn-t-a-function-compiles` (2026-12-20), on `main`
(89d550377).

```brevity
@r = (k Integer) -> {
  h = &k
  return 1
}
```

Problem: compiles. `&k` of an `Integer` param is taken as a function reference. A call of it is
refused ("'c' is an Integer, which isn't called", src/typing.js) and `List.sort(…, &k)` is
refused on that branch ("'k' is an Integer, which isn't a function"), but the reference itself
isn't.

Expected: `&` of a name whose value isn't a function (a scalar, a tuple, a List, a term) is a
compile error saying it isn't a function, wherever it's written: bound, passed, replied. A
compile-error test for each.

## Done

- src/typing.js, a `FnRef`'s type: `&` of a name whose value isn't a function is refused where
  it's written: "'&k': 'k' is an Integer, which isn't a function" (`a Text`, `a tuple`, `a List`,
  a term by its name, `a 'P'`; a union none of whose members is a function, quoted,
  `'Integer | Text'`). A function, `Function`, `Anything`, an actor and a function that may be
  null are references as before. The wording is shared with the call refusal ("… which isn't
  called"), by `shownValue`.
- `__tests__/functions/clause_lists.test.js`: a compile-error test for each, beside the call's.
  Green on js, erlang, rust and browser; the js project green (389 suites).

### Probed

Compiled on js, erlang and rust, alike on each (`main` c253f0f49, the branch). Every refused
shape compiled on `main`.

| shape | `main` | branch |
|---|---|---|
| `h = &k`, `k Integer` (the ticket's) | compiles | refused |
| `@r = (k Text) -> &k`, replied | compiles | refused |
| `ap(&k)`, passed to a function param | compiles | refused |
| `&t`, a tuple; `&xs`, a List | compiles | refused |
| `&p` of a term, bound in a body or a param | compiles | refused, "is a 'P'" |
| `&k`, `k Integer \| Text` | compiles | refused, quoting the union |
| `&k`, `k ((Integer) -> (Integer)) \| null` | compiles | compiles |
| `&k` of a class's instance | compiles | compiles |
| `&f`, `f Anything` | compiles | compiles |
| a file function, a local function, a function param | compiles | compiles |
| `&c` of a file cell | refused ("use '*c'") | the same |

Not probed: a reference to an actor's field (`&a.b`), which isn't a `FnRef`.

## Sent back from review (2026-12-20)

A nullable value still takes a reference:

```brevity
@r = (k Text | null) -> &k
@s = (k Integer | null) -> { h = &k; return 1 }
```

Both compile on main and on the branch, every target. The `FnRef` check counts `m === 'null'`, but
the type is `['%or', 'Text', null]` (a JS `null`), so the null member counts as maybe a function.

1. Count a `null` member as a value: `&k` of `T | null` refused for a non-function `T`; `((F)) | null`
   stays a reference.
2. Compile-error tests for `k Integer | null` (bound) and `k Text | null` (replied).
3. Optional: `&P` of a term's own name reads "'P' is a 'P'"; say it's a term.

### Answered (2026-12-21)

1. **A `null` member is a value:** the `FnRef` check counts a JS `null` as `'null'` is, so `&k` of
   `T | null` is refused for a non-function `T`. A one-slot tuple is read as its slot, so
   `((F)) | null` (held `[["%f", …]]`) stays a reference: test that it compiles.
2. **Tests:** `k Integer | null` bound and `k Text | null` replied, refused; in
   `functions/clause_lists.test.js`, every target.
3. **`&P` of a term's own name** reads "'P' is a term, which isn't a function"; test.

Rebased onto `main` (af01473c2), clean.

### Probed (2026-12-21)

Compiled with the js target (typing is shared); `main` af01473c2.

| shape | main | branch |
|---|---|---|
| `&k`, `k Text \| null`, replied | compiles | refused, quoting the union |
| `&k`, `k Integer \| null`, bound | compiles | refused |
| `&k`, `k Integer \| Text \| null` | compiles | refused |
| `&p`, `p P \| null`, a term | compiles | refused |
| `&k`, `k ((Integer) -> (Integer)) \| null` | compiles | compiles |
| `&k`, `k Anything \| null` | compiles | compiles |
| `&b`, `b B \| null`, an instance | compiles | compiles |
| `&P`, a term's own name | compiles | refused, "is a term" |
| `&k`, `k Integer` (the ticket's) | compiles | refused |
| a file function | compiles | compiles |
