---
created: 2026-12-15
---
# Decide: a Blob's wire form

From `notes/typed-tree-target-values-2026-12-15.md` (Open). Filed by
`typed-tree-each-target-s-values-describe-themselves`.

No note gives a Blob's form on the wire. Today every target sends it as a JSON string, the same as
a Text, and tags it `Text` when its tag is read off the value; erlang writes bytes that aren't
UTF-8 raw, which isn't valid JSON, and js holds a Blob as UTF-8-decoded text, so bytes that aren't
UTF-8 can't be held at all.

Options: a JSON string of its bytes in base64 or hex, told by its `Blob` tag (`Blob` already has
`to_hex`/`from_hex`); an array of byte values; a string with a form of its own (as an address has
`#<…>`). The `typed-tree-*-values-describe-themselves` tickets wait on it for their Blob cases.

## Decisions

- **Base64 in a JSON string** (the user, 2026-12-15), told by its `Blob` tag.
- **Standard base64 with padding, RFC 4648 §4** (the user, 2026-12-15): the most standardized,
  each target's library default (js `btoa`/`Buffer`, erlang `base64:encode`, rust's `base64`
  `STANDARD`).
- **A Blob always keeps its tag** (the user, 2026-12-15: "Not a string. A blob."). Its base64 is
  the JSON string that carries it, never a Text: under `opre-untagged-scalars-2026-12-09.md` an
  untagged string is Text, so a Blob is never untagged.
- **`Blob as Text` of bytes that aren't UTF-8 is a runtime error** (the user, 2026-12-15), as `as`
  fails on a wrong value (`session-2026-11-01-as-renders-or-fails.md`); Text over Blob is UTF-8
  (`file-views-and-codecs-2026-11-27.md`).

## To keep in building it

- **A Blob keeps its bytes:** never unescaped (`#<`, `\`) or put in NFC
  (`text-normalization-2026-12-02.md`). Each target's codec keeps a Blob off the Text path.
- **Untagged places:** a captured cell's state (`capture`/`hydrate`) carries no tags, so a Blob
  cell is read back by the cell's type, as a Float or Decimal cell is.
- **Tests:** about 60 expectations write a Blob's `re` as its text (`re: { result: 'hel' }`);
  each becomes its base64 (`'aGVs'`).

## Order

Built after the values tickets (`typed-tree-js-values-describe-themselves`, js and erlang;
`typed-tree-rust-values-describe-themselves`), the user, 2026-12-15: each target then converts a
value in one place each way, so a Blob's base64 is one change per target at its crossings. Until
then a Blob keeps its tag and today's wire string.

Next: the form in a note (and the 12-09 note's tag rule), each target's codec at its crossings, the
tests.
