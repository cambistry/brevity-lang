---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-map-whose-lambda-s-value-is-a-tuple-bound-in-it-is-refused
---
# Rust: a map whose lambda's value is a Tuple bound in it is refused

Found reviewing `rust-a-tuple-bound-in-a-lambda-doesn-t-build` (2026-12-18). On `main` (2bfac507)
and that branch alike.

```brevity
@whole = (cs List[Text]) -> {
  List.map(cs) (c Text) -> {
    t = (c, k: 2)
    t
  }
}
```

js and erlang compile it; rust's compile throws `rust: a map's function has no value to map to`.
The same Tuple's field as the value (`t.k`) builds and replies (that ticket's tests), and a lambda
replying the Tuple whole outside a map (`w = (c Text) -> { t = (c, k: 2); return t }`, `w("a")`)
replies `['a', { k: 2 }]` on rust.

## Want

- A List function's lambda whose value is a Tuple bound in it maps to that Tuple on every
  target: `List.map`, a filter's and a reduce's neighbours checked.
- A runtime test, every target, beside `functions/loop_and_inlined_lambda_bodies.test.js`.

## Done

**The Want went against a decided rule, and the rule is followed.** `checkListElements`
(src/validate.js) holds that a List's elements are values, never a tuple
(notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md: "no List is typed to a shape, and none
is built of tuples"). A map whose function gives a tuple builds a List of tuples, so the right
answer is a compile error on every target, not a List of the tuple. Rust's refusal was right in
kind; js and erlang compiled it and replied a broken List (`re: ['a', 'b']` with `ty` of
`[Text, { k: Integer }]` each, the named value dropped).

The check read a List's type only where one is written (`typeEnc`, `typeNameEnc`,
`returnTypeEnc`), so it caught `xs = List.map(…)` bound and nothing else. It now reads the
typed tree's `ty` too: a List whose element is a shape of more than one value, or with a named
value. An empty shape is a function's that gives nothing (`over` as a statement) and stands.

Tests: `__tests__/core_types/list_validation.test.js`, "a List of tuples", every target.

(Tried first and reverted: rust's `lambdaTail` reading the spread return, and js and erlang
holding a tuple-valued lambda's reply whole. All three then replied `[['a', { k: 2 }], …]`, a
List the rule forbids.)

### Probed

js / erlang / rust compile, `main` (a87d98fb) beside the branch; the three agree in every row.

| Shape | `main` | branch |
|---|---|---|
| the ticket's: inline `List.map` lambda, `t = (c, k: 2); t` | js, erlang compile; rust refused ("no value to map to") | refused, every target |
| a tuple written out as the lambda's value | compiles | refused |
| `return (c, k: 2)` in the lambda | compiles | refused |
| a function by name replying a tuple (`List.map(cs, &w)`) | compiles | refused |
| in parens, bound (`xs = List.map(cs, (c Text) -> { … })`) | refused | refused |
| the tuple's field as the value (`t.k`, the existing tests) | compiles, replies | unchanged |
| a lambda whose value is one bound value (`t = c + "!"; t`) | compiles | unchanged |
| `over` as a statement, a lambda giving nothing | compiles | unchanged (full js green) |

A filter's and a find's functions give a Boolean, and a reduce's result isn't a List; none builds
a List of what its function gives, so none is touched.

## Note from review (2026-12-19, accepted)

The Want was reversed by the worker: the refusal is right. Follow-up:
`a-list-of-a-function-s-several-values-is-refused-by-its-arity-not-as-a-tuple` (Queued), the
message and the rule it rests on (`notes/tuple-is-the-supertype-of-terms-2026-12-19.md`).
