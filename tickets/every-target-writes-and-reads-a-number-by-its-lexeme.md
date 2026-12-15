---
created: 2026-12-15
---
# Every target writes and reads a number by its lexeme

From `notes/typed-tree-target-values-2026-12-15.md` ("The number lexeme, broken everywhere").
Filed by `typed-tree-each-target-s-values-describe-themselves`.

`opre-untagged-scalars-2026-12-09.md` decided it: an Integer's lexeme has no fraction (`4`), a
Decimal's has its fraction (`4.0`, `1.10`), a Float's an exponent (`4e0`, `1.5e0`). No target
holds it: js and erlang write a whole Float `4`; every target strips a Decimal's trailing zeros
(`1.10` leaves as `1.1`, `2.00` as `2`); none writes a Float's exponent; each JSON reader takes `4`
for an Integer and `1.5` for a Float whatever the `ty`, so the kind survives only where the slot's
declared type converts it back.

Want: each target's JSON writer and reader keep the lexeme (a codec where the library can't, as
the note says), on every message and in the test harness's comparison. Runtime tests on every
target: a Float `4.0` and `1.5`, a Decimal `1.10` and `2.00`, an Integer past 2^64, each replied and
received, through a declared slot and through `Anything`.

Can go ahead of the three `typed-tree-*-values-describe-themselves` tickets: it needs only each
target's codec.
