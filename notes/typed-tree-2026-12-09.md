# One typed tree, self-describing values — 2026-12-09

Decided with the user, 2026-12-09. Builds `every-name-is-typed-2026-12-08.md` (its rule, that every
name has a type and no pass meets "unknown") into the compiler's structure. Extends
`numeric-types-2026-04-21.md` (literals written into a declared type). Supersedes, in
`plover-one-slot-tuple-2026-12-09.md`, "An empty List's is `Anything`".

## The problem

The rule "every name is typed" holds in the notes, not in the code. Types are worked out again
wherever they're needed, and each place can disagree:

- No pass gives every expression a type. Types sit in about fifteen node fields (`typeEnc`,
  `typeNameEnc`, `resultTypeEnc`, `fieldTypeEnc`, `valueTypeEnc`, `outerTypeEnc`, …), filled by
  `mark*` passes interleaved with lowering and checks, some run two or three times.
- `inferType(expr, env)` needs its caller to build the scope. The front end has several scope
  builders (`valueTypeOf`, `inferExpressionTypeEnc`, `scopeTypesEnc`, `resolveObjType`); codegen
  calls `inferType` about a hundred times across three targets. A receiver's class alone was looked
  up in about 45 places.
- What a value is at run time is guessed from its shape, site by site: a string led by `#<` taken
  for an actor, a trailing object taken for named args, a List leaving as its cons cells.
- A rule is implemented more than once: a Decimal literal into a `Float` was accepted by a bind and
  refused by a return.

Each fix closed one path and the next review found the same defect one place over: bound,
unbraced, guarded, captured, in a private function, on another target.

## Decision

1. **Every expression and every binding has one `ty`,** an Plover type encoding (`src/type_enc.js`,
   interned). It replaces the per-node type fields. A compile-time-only form, if one is ever
   needed, never goes on the wire.
2. **A name refers to its binding** (a param, a local, a cell, a capture), and the binding holds the
   name's `ty`. A capture is a reference to the outer binding, so a lambda's body sees what it
   captures with its type.
3. **One typing pass** gives every `ty`: binds, flow narrowing (after a null guard, in an `if`'s
   branches), receivers' classes (a union by its members, null dropped), call replies (declared, or
   to a fixed point over the file's functions), a lambda's params from where it's passed. A node it
   can't type is the one "no type" compile error.
4. **The pipeline is ordered by what needs types:** parse, resolve names, lower what needs no type,
   type, check, lower what needs types, generate.
5. **One assignability function,** used by every check, overload choice and literal.
6. **Codegen reads `ty`** and never infers. A missing `ty` there is a compiler bug.
7. **Every target's values describe themselves at run time:** an Integer, a Decimal, a Float, a
   Text, an actor, a term, a tuple and a List are each told apart by what they are, never by what
   they look like. A value's wire `ty` comes from what it holds.
8. **Each target crosses the wire in one place,** a conversion each way, where a value leaves or
   arrives (a reply, a send's args, a received message). No other site packs, unpacks or guesses.
9. **The reply-shape matrix is the specification and the regression net.** Each shape's reply is
   written once, since it doesn't depend on where the shape stands; the matrix runs it in every
   place (handler, private function, class's function, lambda braced and unbraced, bound, typed,
   guarded, captured, passed to an instance) on every target.

## Rules settled

- **A literal takes the numeric type declared where it's written** (a bind, a default, a return,
  an arg, a field), when it's exact in it: an Integer literal into a Decimal or a Float, a Decimal
  literal into a Float. A Float literal into a Decimal is refused. With nothing declared, the
  lexeme decides (`42`, `3.14`, `3.14e2`).
- **A rest param is a tuple of its args,** positional and named. Replied whole and alone, it is the
  reply; anywhere else it's one value, nested. Given `f(5, "x", k: true)`:

  | Body | `re` | `ty` |
  |---|---|---|
  | `return xs`, `return ...xs`, `v = xs; return v` | `[5, "x", { k: true }]` | `["Integer", "Text", { k: "Boolean" }]` |
  | `return xs, 1` | `[[5, "x", { k: true }], 1]` | `[["Integer", "Text", { k: "Boolean" }], "Integer"]` |
  | `return k: xs` | `[{ k: [5, "x", { k: true }] }]` | `[{ k: ["Integer", "Text", { k: "Boolean" }] }]` |
  | `return xs[1]` | `"x"` | `"Text"` |

- **Whether a call has named args is static:** the call as written (`f(1, k: 2)`), or the message's
  `ty`. Never the last positional value's shape. `w(1, P(x: 2))` goes with
  `ty: [["Integer", ":P"]]`: two positional values, the outer list `op`'s sequence of arg groups.
- **Whether a value is an actor is static:** its binding's type, or, held as `Anything`, the value
  itself (decision 7). Never a string's prefix.
- **`Anything` is a property of a binding,** a constraint on what it may hold. No value is an
  `Anything`; one held by such a binding leaves with its own `ty`.
- **A List's `ty` is the types of what it holds,** distinct: `[1, 2]` is
  `["%t", "List", ["Integer"]]`; `[1, "a"]` is `["%t", "List", [["%or", "Integer", "Text"]]]`;
  `[]` is `["%t", "List", []]`. A receiver checks against its own declared type: an empty List
  fits any `List[T]`.
- **A Float's text is the shortest that reads back the same, with an exponent:** `4e0`, `1.5e0`,
  `1e-7`.

## Phases

0. This note; the matrix given places as an axis and written replies, its rows harvested from the
   open tickets' wanted replies.
1. The typed tree in the front end, alongside today's passes, with a check mode: every existing
   `inferType` or `valueTypeOf` answer compared with `ty`, each difference logged over the whole
   suite. The log measures the gap before codegen changes.
2. Codegen reads `ty`, one target at a time (js, erlang, rust), its own inference and fallbacks
   deleted.
3. Self-describing values and the one wire crossing, per target; the per-site packing deleted.
4. The open tickets' cases run through the matrix: those passing closed, the rest re-scoped.

Each phase ends green, with the matrix no worse.

## Open

- Whether each target's in-memory values already describe themselves: rust holds many as JSON,
  where Text and an address are both strings and number kinds may collapse. Answered in
  `typed-tree-target-values-2026-12-15.md`: no, on any target.
- Which of today's ~100 validate passes need types, and so where each falls in the new order.
  Answered in `typed-tree-pass-inventory-2026-12-10.md`.
- `plover-untagged-scalars-2026-12-09.md` stays a separate proposal; nothing here depends on it.
