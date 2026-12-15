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

## Decision

- **Base64 in a JSON string** (the user, 2026-12-15), told by its `Blob` tag.

## Blocked

Waits on the open points below (the user's), found in the notes:
- **Which base64:** the standard alphabet with padding (RFC 4648 §4), or URL-safe. Leaning:
  standard, padded; every target's library writes it by default.
- **A Blob always keeps its tag.** `opre-untagged-scalars-2026-12-09.md` makes an untagged string
  Text, so if that proposal is taken a Blob is never untagged. Leaning: yes, recorded there.
- **`Blob as Text` of bytes that aren't UTF-8.** `session-2026-11-01-as-renders-or-fails.md`'s
  table says Text ↔ Blob passes both ways, and `file-views-and-codecs-2026-11-27.md` that Text over
  Blob is UTF-8. With a Blob able to hold any bytes, `as Text` of invalid UTF-8 either fails (as
  `as` fails on a wrong value) or replaces (U+FFFD). Leaning: fails.
- **A Blob keeps its bytes:** never unescaped (`#<`, `\`) or put in NFC
  (`text-normalization-2026-12-02.md`). Base64 gives that for free; noted so each target's codec
  keeps a Blob off the Text path.
- **Untagged places:** a captured cell's state (`capture`/`hydrate`) carries no tags, so a Blob
  cell is read back by the cell's type, as a Float or Decimal cell is.
- **Tests:** about 60 expectations write a Blob's `re` as its text (`re: { result: 'hel' }`);
  each becomes its base64 (`'aGVs'`).

Done: nothing on a branch. Next, once settled: the form in a note, each target's codec, the tests.
