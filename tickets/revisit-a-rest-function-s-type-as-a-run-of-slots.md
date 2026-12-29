---
created: 2026-12-23
---
# Revisit a rest function's type as a run of slots

Today: `no-tuple-in-the-typer-codegen-runtimes-or-wire` types a function with a rest param by a run
of slots, `["%many", T]` (the user, 2026-12-23: "go with A, but definitely revisit"): `(...ys) -> {
return ys }` is `{ args: [["%many", "Anything"]], re: [["%many", "Anything"]] }`, in the typer and
in the service document. The tag is the one notes/plover-tagged-forms-2026-11-24.md held for a
variadic run in an entry list; a List's scatter (notes/list-spread-and-gather-2026-12-23.md) has the
same shape, `...t = ...list` a run of the List's element type.

Expect: not decided.

## To weigh

- Whether a reply that is the caller's args (`return ys`) is better said as such than as a run of
  `Anything`: a call here is typed by its own args, a remote's call only by the run.
- A run beside other slots (`return ys, 1`: `[["%many", "Anything"], "Integer"]`): where a reader
  of the encoding can tell the run's end, and whether a run may stand anywhere but last.
- A run typed `List` (`...rest List`, gathering) beside one untyped, in one profile.
- The option set aside: `Anything` in the document, a rest function's type unwritten.

## Done when

A decision, in a note, on a rest function's type and a run of slots in the encoding; the code and
tests brought to it if it changes.
