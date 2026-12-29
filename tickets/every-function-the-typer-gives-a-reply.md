---
created: 2026-12-24
---
# Every function should have its reply from the typer

Follow-up of `one-answer-to-what-a-call-replies`.

Today: a call's reply is read from the typer's reply for its function (src/typing.js `replyTy`,
`repliesSelf`). Some functions have none, and two places fall back to walking their returns
(src/return_shapes.js `returnShapes`): `fnSignatureForm` (src/fn_forms.js) and `typedReplyShapes`
(src/return_shapes.js).

Seen in the corpus (scratch run, branch `t/one-answer-to-what-a-call-replies`), with
`fnSignatureForm` throwing where `replyTy` is undefined:

- functions a pass makes after the typer runs: `new@Pub` (a public class's constructor),
  `__clauses0` (an overload's clause list);
- file functions the typer leaves unwalked: `own = { 6 }` beside `@ownH = { return &own }`, and a
  `g` in another source.

Expect: every function has its reply from the typer, the ones made after it included (made before
it, or typed as they're made), and both fallbacks go, so a function's reply has one answer.

Related: `ownCallType` (src/call_types.js) asks the same question before the typer runs (from
src/bare_calls.js and src/type_namespaces.js); that one is `the-front-end-types-once`'s.
