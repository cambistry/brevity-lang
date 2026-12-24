---
created: 2026-12-22
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-typed-bind-of-a-held-actor-is-lowered-once
---
# A typed bind of a held actor is lowered once

notes/codegen-decides-nothing-2026-12-22.md decision 1, its "Where" rule 3. Found by
`codegen-decides-nothing-inventory-and-its-check`.

`n T = c`, where `c` may hold an actor (a child, an instance made here, a remote) or a value:
the actor is asked for `T` (`$as`), the value checked (`bv_as`). Which, and the check's
descriptor, is chosen in each codegen by its own name sets: js `actorAskedAs`,
`genTypedAssignStmt`; erl `genLocals` (its `holdsAddress` branch); rs
`handleTypedAssign_ChildActorRef`, `_RemoteInstanceVar`, `_LocalInstanceVar` (which calls
`asDescriptor` from src/as_check.js itself), `genRustTypedAssignBody`. An untyped bind from an
address gets neither.

## Work

- `as_check` lowers the bind's value once: an `AsExpr` saying ask or check, with its descriptor,
  read from the value's `ty`.
- Each codegen emits it; the three sortings and rs's `asDescriptor` call go (the check's
  allowlist row for it removed).
- A runtime test on every target for each holder (child, instance here, remote, a value).

## Tests (notes/front-end-tests-2026-12-22.md)

- The rule this ticket lowers is tested in `front`, against the tree's contract: the fields it adds
  to the contract (`the-tree-contract-and-its-check`) each with a `front` test, its refusals there.
- Its end-to-end tests narrowed to rendering cases: one per node kind and field value, per target,
  built from source. A shape that only re-checks the rule in a target is dropped once `front` holds it.

## Decisions

- **The carrier** (2026-12-24): `as_check`'s `holderOf` decides, for `n T = c` with `c` a name read,
  by `c`'s type: an actor (an instance, a dependency's, `Actor`, a remote class, a child, a name
  bound to a construction) gives `AsExpr { expr: c, desc, ask: 'actor' }`; `Anything` gives
  `ask: 'either'` (asked if the value is an actor at run time, else checked); a type it has
  already, or `T` `Anything` or a shape, leaves the bind as it is. An `as` on such a name
  (`return c as T`) binds the same `AsExpr` first. `desc` is null where there's no check (a
  class's type): the reply taken as it comes.
- **Default, not central:** a name typed `Anything` is asked-or-checked on every target, params
  included (js checked nothing there; erlang and rust only for a local bound untyped).
- **How the actor is reached stays each codegen's** (default): a child by its handle or inlined
  dispatch, an instance process by its pid, a cell's instance through the cell, any other by its
  address. That is the receiver's reach, rule 6 (`the-lowered-tree-names-each-call-s-kind`), not
  this rule: the decision to ask, and the check, are read off the node alone.
- `soleValue` (a cell set from an own call, its reply's one value) was already decided in the front
  end; it enters the contract here.

## Done

- `src/as_check.js` `holderOf`, `askedAs`: the bind's value, or an `as`'s local, lowered once.
  The raw-then-check split for an actor source is gone for name reads.
- js: `genExpr` emits an asking `AsExpr` through `#askAs` (a child by `#childSend`, any other by
  `#send`), `_bvHoldsActor` for `either`; `actorAskedAs`, `heldActorTyped` and the service-name
  `$as` branch gone.
- erlang: `erlAskAs`, an expression (`begin … end`), so a branch's bind asks as a body's does;
  `genLocals`'s dependency, child, instance, remote-cell and `holdsAddress` branches,
  `genErlMaybeAsSend` and `genIfBlockBody`'s instance branch gone.
- rust: `rustAskAs` (expressions.js), used by `handleTypedBind_AskAs`, a block's bind and
  `genRustExprBody` (a List lambda's bind); `handleTypedBind_ChildActorRef`,
  `_RemoteInstanceVar`, `_LocalInstanceVar` (and its `asDescriptor` call), `genRustAsSend` and the
  dependency branch of `_DepServiceRef` (now `_MemberValue`) gone. A cell holding an instance is
  reached through the cell.
- Contract: `AsExpr.desc`, `AsExpr.ask`, `SetStatement.soleValue` (front
  `types/held_actor_as.test.js`; printer cases); off UNCONTRACTED. Allowlist: this ticket's ten
  entries gone, the `asDescriptor` typer row among them.
- Tests: `__tests__/types/held_actor_as.test.js` (every target): a child in a cell, an instance
  made here, one whose clause lies, a remote instance, one held as `Anything`, a value held as
  `Anything`; the same in a branch, a lambda and a class's function. js and front green; the
  neighbours (`type_coercion`, `self_as`) on all three.
- Corpus (4057 sources): no compile error; erlang 18 and rust 24 sources change, each a bind of
  this rule; js's preamble.

### Probed

`held_actor_as.test.js` run on main (scratch worktree) and the branch.

| Shape | main js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `o = *One()`, `w Integer = o` (a cell's child) | replies the actor `#<:~One:1>` / same / script doesn't build (E0308) | asked: `1` (all) |
| `o = One()`, `t Text = o` | `"one"` / same / no build | same (all) |
| `o = Liar()`, `w Integer = o` (clause gives Text) | `as Integer: got Text` / same / no build | same (all) |
| `s = Service()`, `n Integer = s` (remote) | `$as` sent, `42` / same / no build | same (all) |
| `a = pass(One())`, `w Integer = a` | `1` / same / no build | same (all) |
| `(v Anything)`, `w Integer = v`, given `"x"` | fails at `w + 1` (`error`) / same / no build | `as Integer: got Text` (all) |
| in a branch: `w Integer = o`; `n Integer = v` given `"x"` | the Text replied as an `Integer` / same / no build | asked; `as Integer: got Text` (all) |
| in a lambda: `t Text = o`, `n Integer = x` | not reached (the step stops at the branch) | `['one', 4]` (all) |
| in a class's function: a cell's child asked, `n Integer = v` | not reached | `5`; `"x"` fails (all) |
| a dependency (`n Integer = Counter`), an `as` on an actor (`c as Integer`) | `type_coercion`, `self_as` green | same (all) |

Not probed: a cell (`c *Anything`) holding an actor, and a union holding an instance (`One | null`):
both stay values, as on main. Filed `a-name-that-may-hold-an-actor-by-a-union-or-a-cell-is-asked`
(top of To Do).

## Landing order (review, 2026-12-24)

`every-bind-takes-one-path` (Accepted) conflicts with this branch in six files (the allowlist,
erlang expressions.js and statements.js, js statements.js, rust expressions.js and statements.js),
and overlaps it in meaning: its decision 2 keeps the `$as` asks in each codegen's merged bind path
(erlang's bind arms keyed on `declaredBind`), which this branch replaces with `AsExpr.ask`. Whichever
lands second takes the asks out of the merged bind paths, keeping `AsExpr.ask` the one decision,
and reruns `held_actor_as` and `front/bind` on every target. Lighter conflicts: `the-front-end-types-once`
(src/as_check.js, the contract test), `one-answer-to-what-a-call-replies` (src/tree_contract.js),
`rename-plover-to-wire` (src/codegen/rust/statements.js; it lands last).
