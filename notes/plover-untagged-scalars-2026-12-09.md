# Plover: scalars travel untagged — 2026-12-09

In discussion with the user, 2026-12-09. The number rule is decided; skipping scalar tags is the
proposal it serves, with the points under Open still to settle. The number rule is implemented
on every target (2026-12-15); skipping scalar tags is not. If taken, it
supersedes, for scalar slots, "an op with args and no `ty` is malformed" in
`untyped-messages-are-suspect-2026-11-27.md`.

## Proposal

`ty` carries no tag for a slot whose value is a JSON scalar: a Text, a number, a Boolean, null.
The slot is skipped, deterministically, and the receiver reads the value's type from the value.
A message whose slots are all scalars carries no `ty`.

- **The sender skips by the slot's type, not the value's look.** An address is a JSON string
  too, and keeps its tag.
- **An untagged string is Text.** It arrives escaped, as today. A raw `#<` in an untagged string
  is an address missing its tag: malformed.
- **Everything else keeps its tag:** an address, a Blob (its base64 is a JSON string, not a Text:
  `blob-wire-form-2026-12-15.md`), a typed value, a List, a Tuple (its shape, with its scalar
  entries skipped), a function.
- **Named and positional stay decidable.** A Tuple's tag is always a list, so a Tuple is never
  skipped: an untagged trailing object in an arg list can only be the named args.

## A number's lexeme is its kind (decided)

Integer, Float and Decimal are all JSON numbers, so the lexeme says which, as Brevity source
does:

| Lexeme | Kind |
|---|---|
| no fraction, no exponent (`4`) | Integer |
| a fraction, no exponent (`4.0`, `0.3`) | Decimal |
| an exponent (`4e0`, `1.5e0`) | Float |

- **It is a serialization rule of Plover** (the user). JSON calls `4`, `4.0` and `4e0` one number;
  Plover doesn't. A Float is always written with an exponent, a whole one included, and a whole
  Decimal with its fraction.
- **A Float is written in its most compact readable form** (the user, 2026-12-15: on the wire a
  value takes its most compact readable form): its shortest digits, one before any point, and an
  exponent, no `.0` and no `+`: `4e0`, `1.5e0`, `2.5e10`, `1e-10` (rust's `{:e}`). A reader takes
  any lexeme of the kind (`4.0e+0` too). `Text` of a Float (`"#{x}"`, `1.5e+0`) is another
  matter.
- **A value held in a slot that allows more than one kind is written as the kind it is,** not as
  it looks: a js Float whole in an `Integer | Float` slot is `4e0`, since js holds an Integer as a
  BigInt and any Number there is a Float.
- **A language whose JSON library can't keep or write the lexeme gets a codec** that does (the
  user). The rule isn't bent for it.
- **A relay that parses and re-serializes must keep the lexeme,** as it must keep an address.

## Why

- A scalar's tag repeats what the value says. Of the `ty` literals in `__tests__`, four in five
  tag only scalars.
- With the lexeme rule, filling the tags back in is exact, so type matching and overload
  dispatch are unchanged: a receiver can restore full tags at the wire and work as before.

## Open

- **The mark for a skipped positional slot** inside a `ty` that stays. JSON `null` is free there
  (a null value's tag is the string `'null'`), though in a type encoding `null` is the null type.
- **What replaces the malformed check.** A receiver can no longer tell a sender that forgot its
  scalar tags from one that had none to send. An untagged array, object or raw `#<` string is
  still malformed.
- **A Decimal's scale:** a Decimal's lexeme is its value with its fraction, a whole one's `.0`
  (`2.0`); whether it keeps a scale beyond its value (`1.10`) is open.
- **A List tagged per element** (a list in a union slot): its tag with every entry skipped.
