---
created: 2026-12-15
---
# Typed tree: rust values describe themselves, crossing in one place

Phase 3 of `notes/typed-tree-2026-12-09.md` (decisions 7 and 8) for rust, from
`notes/typed-tree-target-values-2026-12-15.md`. Filed by
`typed-tree-each-target-s-values-describe-themselves`.

Today a value held as a `serde_json::Value` is told by shape: Integer, Float and Decimal are each
a `Number` (a Decimal's trailing zeros stripped, `BvDecimal::to_value`; `bv_as_kind` calls a whole
Float an Integer, `bv_wire_own_ty` a Float); Text, Blob, an instance (`"box/N"`), an address and a
function value are each a `String` (`bv_wire_own` publishes any string shaped `box/N` as an actor);
a tuple has five `Value` forms (`%tuple`, `%arg`, `%re`, a cell's side tag, a splat); null fits
`List`. Read, not run: the js ticket's table (`typed-tree-js-values-describe-themselves`) is the
cases, run here.

Want:
- One value type inside the program, an enum of the kinds (`Int`, `Dec`, `Float`, `Text`, `Blob`,
  `Bool`, `Null`, `Actor`, `Fn`, `Term`, `Tuple`, `List`), its tag a function of its variant;
  `serde_json::Value` only at the two crossings. `bv_as_kind`, `bv_ty_of` and the native/`Value`
  conversions through the generated code (`toJsonValue`, `convertFromValue`, `bv_val`,
  `bv_to_bigint`) go, and the in-process envelopes with them.
- One conversion out (from reply, test `get`, publish and request alike: a request's Text escaped
  as a reply's is) and one in, numbers by their lexeme.

The largest of the three; may want splitting by kind once started. The js ticket's rows as
runtime tests on every target.

## Blocked

Waits on:
- `every-target-writes-and-reads-a-number-by-its-lexeme` landing (in Review). It reads and
  writes numbers by their lexeme here already (the codec, a whole float a Float, a Decimal with its
  fraction); started from `main`, this would redo and collide with it.
- `decide-a-blob-s-wire-form`, for the Blob wrapper and its cases.

Done: nothing on a branch yet. Next, once both have landed: a branch from `main`, the wrappers and
the one conversion each way, the js ticket's rows as runtime tests on every target.
