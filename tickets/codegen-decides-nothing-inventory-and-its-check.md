---
created: 2026-12-22
commit: https://github.com/cambistry/brevity-lang/compare/main...t/codegen-decides-nothing-inventory-and-its-check
assigned: Chriss-Mac-mini
---
# Codegen decides nothing: the inventory, and the check that holds it

The restructure's first step (notes/codegen-decides-nothing-2026-12-22.md). Every place after the typer that decides meaning instead of
reading it: a type inferred or defaulted, a wire tag chosen, an address resolved to an arm or an
actor, a capture set placed, a `typeEnc`-family field read.

## Work

- **The inventory**, in the note's "Where": each place by file and function, the rule it decides,
  and the lowered-tree field or node that will carry it. Group by rule, not by target: one rule
  decided in three codegens is one row with three places.
- **The check:** a test (beside `__tests__/codegen/`, js project) that fails when a codegen file
  reads a type field other than `ty`, falls back to `'Anything'`, or calls a front-end typer,
  with an allowlist of today's places, each naming the ticket that removes it. A new place fails it.
- **The split:** the inventory checked against the queued tickets
  (`ty-is-the-one-type-field`, `the-front-end-types-once`,
  `the-lowered-tree-carries-each-slot-s-wire-tag`,
  `the-lowered-tree-names-each-function-value-s-arm`, `a-closure-construction-is-one-node`):
  each place is in one, and a rule none covers gets a ticket of its own, filed in Queued.
- The node shapes for an arm and a closure construction proposed in the note, for the user.

No generated code changes.

## Decisions

- 2026-12-22: its note is on `main` (7e0e5e4f6); unblocked. Taken ahead of
  `a-bind-is-one-node-its-type-always-set` (the user), whose typed/untyped path split per target
  is one of the choices this inventories.

## Done

- **The inventory:** notes/codegen-decides-nothing-2026-12-22.md, "Where" (on the branch),
  rules 1 to 8 by rule, each with its places per target, its carrier and its ticket. Measured on
  main 63345cd53: 568 type-field reads in 206 functions, 107 calls of a front-end function that
  reads one (`rustNameTy` 86), 25 `'Anything'` given for a missing type, 14 typer calls;
  `ty-is-the-one-type-field` carries the same figures.
- **The check:** `__tests__/codegen/decides_nothing.test.js`, against
  `__tests__/codegen/decides_nothing_allowlist.json` (272 rows: file, function, kind, count,
  ticket), scanned by `scripts/codegen_reads.mjs` (espree; `--write` rewrites the allowlist,
  keeping each row's ticket). A new place fails it, and so does a place given up and not taken
  off. Kinds: a read of `typeEnc`, `typeNameEnc` or any `…TypeEnc`, `shapeEnc`,
  `attestedAsEnc`, `__asTypesEnc` (member, destructured or named by a string); `'Anything'`
  given by `??`, `||`, a conditional or a default, or written as a type field's value
  (`typeNameEnc: 'Anything'`, `ty: 'Anything'`); a call of a front-end function that reads a type
  field itself, or through what it calls in its module or another (`helper:`, by
  `helperReaders`: `rustNameTy`, `replyTy`, `outer_reads`'s, `subclass`'s through `super_calls`
  and `service_doc`'s `entries`), the front end's entry points excepted (`parse`,
  `runExtractPasses`, `compileAst`, which the browser's compiler runs); a call of what codegen imports from
  type_infer, typing, return_shapes, call_types, as_check or validate, except what reads only
  the tree's shape or a type's structure (`bodyValue`, `bodied`, `withTailReply`,
  `isFunctionValue`, `isOneValue`, `withoutNull`, `nullableElement`) and `readRemote` (a
  document emitted as data), and of `literalsType` and `assignable` (src/assignable.js), with which
  `constructorClause` types an arg and picks an overloaded constructor's clause (its row under
  `the-lowered-tree-names-each-call-s-kind`). A type's algebra giving `'Anything'` (`listElement`,
  `show`) reads no node, and isn't a helper read. The wire-tag, arm and capture decisions are in the inventory, not
  the check: they're whole functions, which their tickets replace.
- **The split:** every rule is in a queued ticket. Two were in none, filed in Queued ahead of
  `retire-the-reply-shape-matrix-for-targeted-tests` (which doesn't yet depend on them):
  `a-typed-bind-of-a-held-actor-is-lowered-once` (rule 3) and
  `the-lowered-tree-names-each-call-s-kind` (rule 6). Own cells saved per call and replays on
  a cell set are put with `a-closure-construction-is-one-node` (rule 7) and asked about below.
- **The node shapes,** proposed in the note's "Open", for the user: `FnAddress` grown to every
  function value, naming a row of one arm table (`ast.arms`), numbered once in source order;
  and `Closure` (`site`, `fn`, `captures` by name, binding, `ty` and `by: value | cell`).
  Questions for the user: a construction's identity (addressed under its site, or the site's
  one address holding captures per holder); whether own cells and replays read `captures` or
  keep lists of their own.

### Probed

No compiler or target source changes (notes, a script, a test and its fixture), so there is no
language shape to probe: generated code is `main`'s on every target. The check itself:

| What | main | branch |
|---|---|---|
| `decides_nothing.test.js` on js, erlang, rust, browser | absent | 16 passed |
| a new `n.typeEnc ?? 'Anything'` in a codegen file | not caught | caught, both kinds (`over …`) |
| the scan's own sample (each kind, by function; a helper call; `'Anything'` written) | absent | passes |
| the review's plant: `probeNew(n) { return rustNameTy(n) ?? replyTy(n); }` in `rust/statements.js` | not caught | caught: `over … helper:rustNameTy`, `over … helper:replyTy` |
| a planted `({ ...n, typeNameEnc: 'Anything' })` in `rust/statements.js` | not caught | caught: `over … anything` |
| the plants removed | | no over, no under |

## Sent back from review (2026-12-22)

The check misses a type read made through a front-end helper: it scans only `src/codegen`, so a
codegen call of a `src/` function that reads a type field itself counts as nothing.

- `rustNameTy` (src/shape_holds.js) reads `d.typeNameEnc ?? d.typeEnc ?? … ?? heldTy(n.value)`;
  rust codegen calls it 79 times (`expressions.js` 34, `statements.js` 40, others 5).
- `replyTy` (src/singleton_classes.js) reads `typeEnc` and tests it against `'Anything'`.

Planted in `src/codegen/rust/statements.js`:

```js
export function probeNew(n) { return rustNameTy(n) ?? replyTy(n); }
```

| | main | branch |
|---|---|---|
| the planted call | no check | not caught (no over/under) |

Also: a type written as `'Anything'` in an object (`typeNameEnc: 'Anything'`, rust
`handlers.js:1544`, `program.js:394`) isn't counted; the scan skips object keys.

Before readying again:

1. Count each codegen call of a `src/` helper that reads a type field other than `ty`: at least
   `rustNameTy` and `replyTy`, by listing them per module or by scanning the imported function
   for type-field reads. Check `assignable` (`literalsType`), `param_defaults`, `type_defaults`
   and `outer_reads` too; `held`, `heldTy`, `nameTy`, `captureTy`, `findBinding` read only `ty`
   or the tree. Each new row under its ticket.
2. Count a type field written with `'Anything'` as an object property.
3. Bring the 829/19 figures in the note's head and in `ty-is-the-one-type-field` into line with
   the measured 568 and 23.
4. A case in the scan's sample test for a helper call.

Answered (2026-12-22): 1. helper reads counted, by `helperReaders` (above); of the modules named,
`assignable`'s `literalsType` and `assignable` count as typers, and what codegen calls of
`param_defaults` and `type_defaults` reads no type field. 2. `'Anything'` written as a type field
counted: rs `genRustProgram` (program.js:394) and `genRustChildMethods` (handlers.js:1544), the two
the review named.
3. The note's figures were already the measured ones on the branch; `ty-is-the-one-type-field`'s
brought into line (568, 107 through helpers, 25). 4. The sample covers a helper call, a helper
that doesn't read (`heldTy`), a type's algebra (`listElement`) and `'Anything'` written.
