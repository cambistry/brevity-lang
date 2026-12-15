---
created: 2026-12-15
---
# Typed tree: erlang values describe themselves, crossing in one place

Phase 3 of `notes/typed-tree-2026-12-09.md` (decisions 7 and 8) for erlang, from
`notes/typed-tree-target-values-2026-12-15.md`. Filed by
`typed-tree-each-target-s-values-describe-themselves`.

Today a binary is Text, a Blob, an address or a function value (`bv_as_kind` calls each Text); a
whole float is an Integer (`bv_as_kind`, `json_encode` writes `4`); a pid and a fun have no kind
(`Tuple`) and encode as `null`; a tuple is a `{Pos, Named}` pair only while bound, a flat list with
a trailing map once replied or passed; a term is put in its wire form at each reply site
(`erlTypeWireWrap`, eight sites); a Decimal leaves as a bare number and comes back one unless the
param says exactly `Decimal`. Read, not run: the js ticket's table
(`typed-tree-js-values-describe-themselves`) is the cases, run here.

Want:
- Wrappers for an address, a Blob, a function value and a tuple (`{bv_addr, B}`, `{bv_blob, B}`,
  `{bv_fn, …}`, the pair kept through replies and args), so a bare binary is Text and a bare list a
  List; a float a Float whatever its value; a term a map to the crossing.
- One conversion out and one in, numbers by their lexeme; `bv_to_wire` per site, the shape guesses
  (`bv_wire_split_`, `bv_type_tuple_`, `bv_object_untyped_`, the `#<` prefix tests) and
  `bv_wire_call_`'s `Anything` tag for an untagged arg go.

The js ticket's rows as runtime tests on every target.

## Blocked

Waits on:
- `every-target-writes-and-reads-a-number-by-its-lexeme` landing (in Review). It reads and
  writes numbers by their lexeme here already (the codec, a whole float a Float, a Decimal with its
  fraction); started from `main`, this would redo and collide with it.
- `decide-a-blob-s-wire-form`, for the Blob wrapper and its cases.

Done: nothing on a branch yet. Next, once both have landed: a branch from `main`, the wrappers and
the one conversion each way, the js ticket's rows as runtime tests on every target.
