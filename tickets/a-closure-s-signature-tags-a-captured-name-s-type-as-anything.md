---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-closure-s-signature-tags-a-captured-name-s-type-as-anything
---
# A closure's signature tags what it computes from a captured name `Anything`

Found working `an-overload-that-reads-its-function-s-names-is-no-value`; the same on `main`
(2bfac507).

```brevity
@plain = (n Integer) -> {
  g = (x Integer) -> x + n
  return &g
}
```

`plain(10)` replies `#<:plain:g>`, tagged `["%f", { args: ["Integer"], re: ["Anything"] }]`: `x + n`
is an Integer, but the signature is worked out from the lambda alone, where the captured `n` has
no type. The same for an overload that reads its function's names (on that ticket's branch).
Without the capture, `(x Integer) -> x + 1`, it's `re: ["Integer"]`.

Want: the signature's reply typed as the body is, captures included, with a test on every target.

## Done

The tag a reply's field gets for a lambda (`wireTag`, set in src/validate.js before the typing
pass: a local lambda by `&g`, or a lambda written as the value) worked its reply out from the
lambda alone, where a captured name has no type. `retagFunctionReplies` (src/validate.js), once
names are typed: a field whose tag is one signature and whose value's typed-tree type is one
takes that type's reply, its `writes` kept; a reply the typed tree doesn't know (`Anything` in it)
leaves the tag as it was. An overload lifted from a body (`__clausesN`, a `FnAddress` field) has its
tag worked out again from its clauses, typed by then (`fnValueForm`).

Test: `__tests__/functions/lambda_value.test.js`, "one that captures a name is tagged by what it
computes from it: by reference, written as the reply, an overload", every target: `re: ['Integer']`
for each, the overload's capturing clause too.

### Probed

| Shape | `main` | branch, every target |
|---|---|---|
| the ticket's: `g = (x Integer) -> x + n`, `return &g` | `re: ['Anything']` | `re: ['Integer']` |
| `return (x Integer) -> x + n` | `re: ['Anything']` | `re: ['Integer']` |
| `g = (k Integer) -> k + 1`, no capture (existing test) | `re: ['Integer']` | unchanged |
| `g = ((x Integer) -> x + n, else -> 0)`, `return &g` | first clause `re: ['Anything']` | `re: ['Integer']` |
