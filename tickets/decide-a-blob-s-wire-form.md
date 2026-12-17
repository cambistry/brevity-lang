---
created: 2026-12-15
---
# A Blob travels as base64

From `notes/typed-tree-target-values-2026-12-15.md` (Open). Filed by
`typed-tree-each-target-s-values-describe-themselves`.

Today every target sends a Blob as a JSON string, the same as a Text, and tags it `Text` when its
tag is read off the value; erlang writes bytes that aren't UTF-8 raw, which isn't valid JSON, and
js holds a Blob as UTF-8-decoded text, so bytes that aren't UTF-8 can't be held at all. The
`typed-tree-*-values-describe-themselves` tickets wait on it for their Blob cases.

## Decided

The form is decided (the user, 2026-12-15) and recorded in `notes/blob-wire-form-2026-12-15.md`:
its bytes in standard padded base64 (RFC 4648 §4) in a JSON string, always tagged `Blob`; nothing
in it unescaped, scanned for an address, interpolated or normalised; `Blob as Text` of bytes that
aren't UTF-8 a runtime error, `Text as Blob` its UTF-8 bytes. What follows is the build.

## Decided (the user, 2026-12-17)

- **Rust holds a Blob as its bytes here,** as js (a `Uint8Array`) and erlang (a binary) do:
  `BvBlob`, a `Vec<u8>`, in a slot typed `Blob`, and `Value::Blob` the same bytes
  (`notes/rust-typed-slots-hold-natives-2026-12-16.md`): the Blob methods, `as` between Text and
  Blob, equality. This is the Blob half of `typed-tree-rust-typed-slots-hold-values`; that ticket
  keeps the other half, each native/`Value` conversion chosen by the slot's `ty`.
- Defaults: base64 made and read only at each target's crossings; `Blob as Text` of bytes that
  aren't UTF-8 fails as a wrong `as` does; the browser by `btoa`/`atob`.

## To keep in building it

- **A Blob keeps its bytes** (the note, "Nothing in it is read"): each target's codec keeps a
  Blob off the Text path, out and in.
- **Untagged places:** a captured cell's state (`capture`/`hydrate`) carries no tags, so a Blob
  cell is read back by the cell's type, as a Float or Decimal cell is.
- **Tests:** about 60 expectations write a Blob's `re` as its text (`re: { result: 'hel' }`);
  each becomes its base64 (`'aGVs'`).

## Order

Built after the values tickets (`typed-tree-js-values-describe-themselves`, js and erlang;
`typed-tree-rust-values-describe-themselves`), the user, 2026-12-15: each target then converts a
value in one place each way, so a Blob's base64 is one change per target at its crossings. Until
then a Blob keeps its tag and today's wire string.

Next: each target's codec at its crossings, the tests.
