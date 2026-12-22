# A Blob travels as base64, always tagged — 2026-12-15

Decided with the user, 2026-12-15 (ticket `decide-a-blob-s-wire-form`). Settles "A Blob's wire
form" in `typed-tree-target-values-2026-12-15.md` (Open), and adds Blob to the values that keep
their tag in `plover-untagged-scalars-2026-12-09.md`.

## Decision

- **A Blob's wire form is its bytes in base64, in a JSON string,** told by its `Blob` tag:
  `re: "aGVs", ty: "Blob"` for the bytes of `hel`.
- **Standard base64 with padding, RFC 4648 §4:** the alphabet `A–Z a–z 0–9 + /`, padded with
  `=`. Each target's library default (js `btoa`/`Buffer`, erlang `base64:encode`, rust's `base64`
  `STANDARD`). A writer doesn't escape `/` (JSON allows `\/`; a reader takes either).
- **A Blob always keeps its tag.** It is not a string: its base64 is only the string that carries
  it. An untagged string is Text (`plover-untagged-scalars-2026-12-09.md`), so a Blob is never
  untagged, in a List's per-element tags, a union slot or an `Anything` slot alike.
- **An empty Blob** is `""` tagged `Blob`; an untagged `""` is the empty Text.
- **`Blob as Text`** reads its bytes as UTF-8 (`file-views-and-codecs-2026-11-27.md`): bytes that
  aren't UTF-8 are a runtime error, as `as` fails on a wrong value
  (`session-2026-11-01-as-renders-or-fails.md`). **`Text as Blob`** is its UTF-8 bytes and never
  fails.
- **Base64 that doesn't decode is malformed.** A string under a `Blob` tag that isn't standard
  padded base64, strictly (the unused bits of its last digit zero, no padding missing), makes the
  message malformed, as a one-slot tuple in brackets does: a request is refused with `bad_op`
  under its op's name and the actor goes on; a reply fails the call waiting on it. Inside a List,
  an `Anything` slot or a type's field alike. (Decided with the user at review, 2026-12-17.)
- **A Blob in `"#{…}"` is a compile error,** naming `b as Text` (its UTF-8), `Blob.to_hex(b)` and
  `Blob.to_base64(b)`: bytes become Text only by a conversion written, as `Blob as Text` is.
  (The user, at review, 2026-12-17.)
- **A Text literal where a Blob is wanted** (`b Blob = "hi"`) is that Text `as Blob`, its UTF-8
  bytes, as a literal takes the form its annotation asks for (`d Decimal = 0`): every target holds
  a Blob as its bytes, never as the literal's text.

## Nothing in it is read

A Blob's string is its base64 and nothing else. It is never unescaped, never scanned for an
address, never interpolated and never normalised (`text-normalization-2026-12-02.md`): each
target's codec keeps a Blob off the Text path, on the way out and in. The alphabet has no `&`
(an address's lead, `plover-addresses-lead-with-ampersand-2026-12-10.md`) and no `\`, so there is
nothing in it to read.

## Where no tag travels

A captured cell's state (`capture`/`hydrate`) carries no tags: a Blob cell's value is read back
by the cell's declared type, as a Float or Decimal cell is.

## Why

- **The most compact readable form** (the user's rule for the wire, 2026-12-15): base64 is a
  third larger than the bytes, hex twice as large, an array of byte values about four times.
- **Valid JSON for any bytes.** Today erlang writes bytes that aren't UTF-8 raw, which isn't JSON,
  and js holds a Blob as decoded text, so such bytes can't be held at all.
- **A form of its own inside the string** (as an address has its lead) would need escaping in
  Text; the tag already says what the string is.

## Considered

- **Hex** (`Blob` has `to_hex`/`from_hex`): readable byte by byte, twice the size.
- **An array of byte values:** no decoding, but the largest, and an array's tag is a List's.
- **URL-safe base64, or no padding:** less standard; no target's default.
