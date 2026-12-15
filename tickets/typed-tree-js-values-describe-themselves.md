---
created: 2026-12-15
---
# Typed tree: js values describe themselves, crossing in one place

Phase 3 of `notes/typed-tree-2026-12-09.md` (decisions 7 and 8) for js and the browser, from
`notes/typed-tree-target-values-2026-12-15.md`. Filed by
`typed-tree-each-target-s-values-describe-themselves`.

Today a string is Text, a Blob, an address or a lambda's label; a whole `number` is an Integer; a
tuple, a List and a term's wire form are told by their keys (`_bvAsKind`, `BvObject.pack`,
`_bv_is_cell`, …). Each wrong reply below is run (`id = (x Anything) -> x` unless said):

| Sent | Replied | Wants |
|---|---|---|
| a Float `4.0` | `re: 4, ty: "Integer"` | `re: 4e0, ty: "Float"` |
| a Decimal `1.10`, declared | `re: 1.1` | `re: 1.10, ty: "Decimal"` |
| inbound `"#<abc>"` tagged `*` | `ty: "Text"`, escaped | an actor |
| a Blob | `ty: "Text"` | `ty: "Blob"` |
| `&g` | `ty: "Tuple"`, no `re` | the function value, its `%f` tag |
| `Q(3)` (a term of one field) | `re: 3, ty: "Integer"` | `ty: ":Q"` |
| `P(x: 1, y: 2)` | `ty: [[{…}]]` (bracketed) | `ty: ":P"` |
| a Tuple `(head: 1, tail: 2)` | `re: [1, null]` (its `ty` right) | `re: { head: 1, tail: 2 }, ty: { head: "Integer", tail: "Integer" }` |
| inbound `null`, `x as List[Integer]` | passes, `List.size` 0 | refused, as on erlang: `[]` is the empty List |

Want:
- Representations of their own for an address, a function value, a tuple, a List and a term; a
  Blob a `Uint8Array`; an Integer always a BigInt. A value's kind is its class, its tag a function
  of it; the shape tests go.
- One conversion out (a value to its JSON and tag) and one in (JSON and `ty` to a value), numbers
  by their lexeme (`opre-untagged-scalars-2026-12-09.md`). The per-site packing in codegen
  (`wireValue`, `argWireVal`, `genReBody`'s wire forms) and the runtime's repeats (`#send`,
  `#fire`, `#childSend`, `#sendNew`, `#_wireOwn`) go.
- Decide (the note's Open): an own function's call passes values, or keeps its message round trip.

Each row above a runtime test on every target. Waits on a Blob's wire form for its row.

## Rechecked (2026-12-15, after the typing pass, 0921876c)

At review of the investigation: a Decimal held as `Anything` and a Tuple `(1, k: "a")` already
reply as wanted, so their rows are gone from the table; `(head: 1, tail: 2)`'s `ty` is right, its
`re` still a List cell. Added `null` taken as a List (the gap of
`session-2026-11-01-as-renders-or-fails.md`; erlang refuses it). A term loses its tag through an
`Anything` param, not bound to an `Anything` local (`notes/typed-tree-target-values-2026-12-15.md`).

## Blocked

Waits on:
- `every-target-writes-and-reads-a-number-by-its-lexeme` landing (in Review). It does this
  ticket's number part on js (an Integer a BigInt, a Float a Number, `receive` converting each
  number by its tag, the codec by lexeme) and its `_bv_scalar_map`/`_bv_message_map` walk; started
  from `main`, this would redo and collide with it.
- `decide-a-blob-s-wire-form`, for the Blob row (and how a `Uint8Array` crosses).
- The question below.

Question: an own function's call (the actor calling its own function) — passes values in the
process, or keeps its message round trip (`#selfSend` → `#dispatch` → reply)?
- Options: (a) values passed, as any in-process function call: the wire conversions run only at
  the crossing, decision 8's one conversion each way; (b) the round trip kept, each own call a
  message, conversions on it, as today.
- Leaning: (a). The round trip is why replies are put in wire form at many sites; with (a) those
  go, and a value keeps its class through an own call.

Done: nothing on a branch yet. Next, once unblocked: a branch from `main`, the representations
(address, function value, tuple, List, term; Blob a `Uint8Array`), the one conversion each way,
the table's rows as runtime tests on every target.
