---
created: 2026-12-10
---
# Fix: an overload's clause is picked differently per target, and a Text clause beside an actor type's fails

Follow-up of `typed-tree-one-assignability-function` (2026-12-10).

Problem: on `main` and on that branch alike, the targets disagree:

```
first = (x Decimal) -> "decimal"
first << (x Integer) -> "integer"
@c = { return first(2) }       \ js: "integer"; erlang: "decimal"

kind = (x Text) -> "text"
kind << (x Decimal) -> "decimal"
@a = { return kind(2) }        \ js: raises; erlang: "decimal"
```

Erlang's `Decimal` clause takes an Integer at run time; js's doesn't. The compile-time check
passes both: overload choice takes a literal as its own type, and a clause it can't judge is a
"maybe".

Expect: the same clause on every target, compiled and run. The compiler chooses statically and writes
the literal as the chosen clause's type, so every target dispatches alike; `kind(2)` then replies
"decimal" everywhere, or is refused if widening is left out of overload choice. Which clause isn't
decided.

Decide: which clause a literal picks. The literal rule (notes/typed-tree-2026-12-09.md, "Rules
settled"; `src/assignable.js`) widens a literal written where one type is declared. Among clauses,
it is open:
- its own type's clause first, wherever it stands, then the first that takes it by widening; or
- the first clause that takes it, by its own type or widening ("first match wins").

## From `an-overload-of-text-against-an-actor-type-fails` (merged 2026-12-29)

_Fix: an overload of Text against an actor type fails_

Found reviewing `an-element-appended-inside-a-function-arrives-as-its-address-text`.

Problem: a call to an overload with a `Text` clause and an actor type's clause fails, given the
actor, on `main` too, at file level as in a function:

```brevity
Box = (n Integer) -> *{
  @n = { return n }
}
kind = (x Text) -> "text"
kind << (x Box) -> "box"
top = Box(1)
@file = () -> kind(top)
```

`@file` replies `ex: { file: "error" }` (js). Overloads between two actor
types pass (`__tests__/functions/overload_in_process.test.js`), as does `Text` against `Integer`.
Other targets not probed.

Expect: `@file` replies `"box"`.

## Merged from

- `an-overload-of-text-against-an-actor-type-fails`

Each holds its own history. Title before the merge: _Fix: a literal arg to an overloaded function picks its clause differently per target_.

## Decision

The first clause that takes the literal, by its own type or by widening: clauses are a match
sequence, "tried in order, the first that takes the call runs. Nothing about a clause's shape changes
that" (the user, 2026-12-06; notes/values-in-params-2026-12-04.md). A literal's own type first,
wherever its clause stands, would order clauses by their shape.

## Done

On `t/the-targets-agree`, commit f34411e9d.

- `src/validate.js`: a clause's fit judges a literal arg as it widens (`argFit`, `acceptsArg` with the
  literal). `checkOwnCall` takes, for an overload, the first clause its args certainly fit after only
  those they certainly don't (`firstSure`), and checks and widens its literals against it
  (`checkClauseTypes`, `widenLiteral`). Where an earlier clause might fit, the call's values choose, as
  before.
- `src/codegen/enc_names.js` `typeTag`: an actor of one of the program's classes is tagged with its
  maker's address (`:~Box`), as `paramTag` expects it. It was the bare class name, which no clause of
  that class matched: the `held(top)` case.
- Tests: `__tests__/functions/overload_literal.test.js` (every target) and
  `__tests__/front/functions/overload_literal.front.test.js` (the args' tags).
  `call_to` and `slot_tags` front tests expected the bare name (`"Box"`) as a construction's reply's
  and a held actor arg's tag: they expect `":~Box"`.

### Probed

| Case | Without | With |
|---|---|---|
| front, `first(2)`, `kind(2)` args' tags | `"Integer"`, `"Integer"` | `"Decimal"`, `"Decimal"` |
| `first(2), kind(2), own(2), kind("a")`, js, erlang, rust, browser | — | `decimal, decimal, integer, text` on each |
| `held(top)`, js and erlang, the tag fix alone missing | `ex: { actor: "error" }` | `"box"` |
| `held(top)`, rust, browser | — | `"box"` |

js 5104 passed with the change.

## Sent back from review (2026-12-31)

Reviewed at f34411e9d. A literal arg and the actor clause are right everywhere (file, a class's
function, a local overload, a lambda, `-2`); a non-literal arg still runs a different clause on rust.

```brevity
first = (x Decimal) -> "decimal"
first << (x Integer) -> "integer"
@var = (n Integer) -> first(n)
@nested = { return first(List.size([1, 2])) }
```

```
→ { id: '5', op: { var: 2 }, ty: 'Integer', fr: 'c' }
js, erlang  ← { id: '5', re: 'integer', ty: 'Text', to: 'c' }
rust        ← { id: '5', re: 'decimal', ty: 'Text', to: 'c' }              (main the same)
→ { id: '8', op: 'nested', fr: 'c' }
js, erlang  ← { id: '8', re: 'integer', ty: 'Text', to: 'c' }
rust        ← { id: '8', re: 'decimal', ty: 'Text', to: 'c' }              (main the same)
```

An Integer value isn't a Decimal (`d = (x Decimal) -> …; d(n)` is refused, every target), so by the
Decision the Integer clause is the one. `firstSure` finds it, but only a literal is written into the tree;
rust's matcher lets an Integer into the Decimal clause.

1. The clause `firstSure` chose is the call's in the lowered tree, read by every target (no target's own
   matcher deciding a call the compiler settled): `var(2)` and `nested` reply "integer" on rust.
2. Both in `overload_literal.test.js`, every target.

## Done again (2026-12-31)

A fixup of this child's commit on `t/the-targets-agree`.

1. **The clause is the call's, in the tree.** `src/validate.js` numbers each clause of an overload in its
   actor, in order (`FunctionDecl.overloadClause`), and a call whose clause `firstSure` chose names it
   (`FunctionCallExpr.overloadClause`); both in the tree's contract (src/tree_contract.js), shown by
   `printContract` (`, clause 1`). Every target runs the named clause, in the file and in a class,
   its matcher used only for a call that names none:
   - js: the call's `_cl` on its in-process message (`#selfSend`); an overload's arm takes it from `__self`.
   - erlang: `{bv_cl, K, Args}` to `self_send`/`<class>_self_send`, put on the message under an atom no
     wire message can hold; `clauseNamed` runs that clause's function, for the file's chain and a class's.
   - rust: `self_send_cl` puts `_cl` on the in-process message (the arm's guard reads it from `__self`);
     a class's call sets `call_clause`, which the chosen arm takes and clears.
   That's three per-target readings of the one decision, none deciding.
2. **An arg of Anything is never sure to fit a narrower clause** (`argFit`): such a call names none, and
   its value picks the clause as it runs. Without it, `held(v)` of `(v Anything)` would have named the
   Text clause and sent a Box there.
3. **Tests:** `overload_literal.test.js` has `@value`, `@nested` and a class's `@inClass`; the front test
   has the clause numbers, `@value`/`@nested` naming clause 1 and `@maybe` naming none.

### Probed

| What | js | erlang | rust |
|---|---|---|---|
| `{ value: 2 }`, `first(n)` | integer | integer | integer (decimal before) |
| `nested`, `first(List.size([1, 2]))` | integer | integer | integer (decimal before) |
| a class's `pick(List.size(…)), pick(2)` | integer, decimal | integer, decimal | integer, decimal (decimal, decimal before) |
| `overload_literal`, four targets | 20 passed | | |
| front | 6026 passed | | |
| js project | 5133 passed | | |
