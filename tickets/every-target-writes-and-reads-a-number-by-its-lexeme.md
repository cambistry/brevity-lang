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

## Decisions (defaults taken)

- **A Float's canonical lexeme** (the 12-09 note's Open item) is Brevity's own Float text, as
  `Text` of a Float gives it: its shortest digits, one before the point, and a signed exponent
  (`4.0e+0`, `1.5e+0`, `2.5e+10`, `1.0e-10`). Valid JSON, and the same on every target. Recorded
  in the note's Open section for the user to confirm.
- **A Decimal's lexeme** is its held value with its fraction, a whole one's `.0` (`2.0`). It
  keeps no scale beyond what's held: `1.10` is held as `1.1` (a literal's trailing zeros are
  dropped, `parseDecimalLiteral`), and a received `1.10` reads as `1.1`. Whether a Decimal keeps
  its scale is filed as `decide-whether-a-decimal-keeps-its-scale`.
