---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/decide-a-blob-s-wire-form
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

## Done

- **Each target's crossings:** js `_bv_sorted` out, `_bvByTag`/`_bv_from_wire` in
  (`_bv_blob_b64`/`_bv_blob_unb64`, the browser's `btoa`/`atob`); erlang `bv_text_map_` hands a
  Blob leaf to `bv_text_esc_`/`bv_text_unesc_` as `{bv_blob, B}`; rust `Value::Blob(Vec<u8>)`,
  `to_wire` and `bv_in_leaf`.
- **Rust holds bytes:** `BvBlob(Vec<u8>)` (a newtype: `Vec<u8>` meets `Vec<T>`'s `IntoValue`),
  `BvBytes::bv_bytes()` for a Blob's bytes from any holder; the Blob methods on bytes, as js's.
  The Blob half of `typed-tree-rust-typed-slots-hold-values` is done here.
- **`as`:** `Blob as Text` reads UTF-8 and fails `as Text: got Blob` on other bytes, on all three
  (js a fatal `TextDecoder`; erlang `unicode:characters_to_binary`; rust `String::from_utf8`).
- **A Text literal where a Blob is wanted** becomes `"…" as Blob` in `widenLiteral`, so each
  target makes its bytes through its own `as` (the note says so).
- **Cells:** a Blob cell's state is its base64, hydrated and captured by the cell's type.
- **Tests:** `core_types/blob_wire.test.js` (bytes that aren't UTF-8, `as Text` both ways, the
  empty Blob, a List, through `Anything`, a term's field in and out, equality, a cell); the Blob
  expectations elsewhere rewritten to base64.
- Reply-shape report (`report:shapes --against` main): no shape differs.

### Probed

One script, `/+4=` (ff ee, no UTF-8) in, js / erlang / rust; `main` at d24d2b16.

| Shape | main (all three) | branch (all three) |
|---|---|---|
| bare `(b Blob) -> b` | `/+4=` `Blob` | same |
| named `(data: b)` | `{data: /+4=}` | same |
| a file function's whole value | `/+4=` | same |
| a lambda | `/+4=` | same |
| a class's function | `/+4=` | same |
| typed `c Blob = b`, untyped `c = b` | `/+4=` | same |
| guard, both branches (`AA==` for the other) | `/+4=`, `AA==` | same |
| named arg `(b: Blob)` | `/+4=` | same |
| deferred `-->` | `/+4=` | same |
| cell write `put!` | `/+4=` | same |
| `List[Blob]` param, each element tagged | not run | passes, echo and `Blob.size` of the first |
| `"hé" as Blob` | `"hé"` (its text) | `"aMOp"` (its UTF-8 bytes) |
| `"#{Blob.size(b)}"` | `"4"` (the base64's length) | `"2"` |

The two that differ are the fix. Not probed: the dom and browser projects separately (the browser
runs `blob_wire` in the suite).

## Decided (the user, 2026-12-17, at review)

- **A Blob in `"#{…}"` is a compile error,** naming `b as Text`, `Blob.to_hex(b)` and
  `Blob.to_base64(b)`: bytes become Text only by an explicit conversion, as `Blob as Text` is.
  Written into `notes/blob-wire-form-2026-12-15.md` on this branch.

## Sent back from review (2026-12-17)

Reviewed at `828654ec`, on `main` 9ee8c030. Probed with 19 shapes on js, erlang and rust: the
three agree on a Blob through `Anything` and `Text | Blob`, in a `List[Anything]`, as an outgoing
call's arg (typed and `Anything`), a public Blob cell's write, read and `$sub`, `== ("hi" as Blob)`,
`Blob.from_base64` / `to_base64`, and a Text-tagged arg to a Blob param (`unhandled`, as on `main`).

1. **Base64 that doesn't decode, in a Blob slot, takes the actor down.**

   ```brevity
   @size = (b Blob) -> Blob.size(b)
   ```

   `{ id: '1', op: { size: '!!!' }, ty: 'Blob', fr: 'c' }` (and `'abc'`):

   | Target | `main` | branch |
   |---|---|---|
   | js | `re: 3` (the raw string's length) | throws "Invalid character" out of the actor; each message after it, a valid one too, throws |
   | erlang | `re: 3` | no reply; the actor exits |
   | rust | `re: 3` | decodes it anyway, `re: 2` |

2. **A Blob in `"#{…}"` doesn't build on rust.**

   ```brevity
   @interp = (b Blob) -> "#{b}"
   ```

   | Target | `main` | branch |
   |---|---|---|
   | rust | `"aGk="` | build fails: `no method named bv_str found for reference &BvBlob` |
   | js | `"97,71,107,61"` | `"104,105"` (the bytes, comma-joined) |
   | erlang | `{bv_dyn,<<"aGk=">>,<<"Blob">>}` | `{bv_dyn,<<"hi">>,<<"Blob">>}` |

Not probed: the browser project apart, a Blob inside a term in an `Anything` slot, a Blob map key.

### Before readying again

1. Base64 that doesn't decode (standard padded, RFC 4648 §4), in a slot tagged `Blob`, is refused
   with an error reply naming the arg, as the other malformed messages are, and the actor goes on:
   js, erlang and rust (rust strictly, not lenient). A runtime test on every target: the refusal,
   then a valid message answered.
2. A Blob interpolated (`"#{b}"`, any Blob-typed value) is a compile error naming `b as Text`,
   `Blob.to_hex(b)` and `Blob.to_base64(b)` (decided above), on every target, with a compile-error
   test; the rule in `notes/blob-wire-form-2026-12-15.md`.
