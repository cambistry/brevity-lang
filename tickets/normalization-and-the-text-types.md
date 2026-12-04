---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/f08ded475e0da28e7283f081412d87ddb714a5b7
---
# Normalization and the text types

Precomposed `é` (U+00E9) and `e` plus a combining acute (U+0065 U+0301) are the same text to a
reader, but not to Brevity: as Text (codepoints) their sizes are 1 and 2 and they're unequal; as
GraphemeText both have size 1, yet `==`, `contains` and `index_of` still disagree. Nothing
normalizes, and an app can't without Unicode's data.

To decide:
- Is text normalized at a boundary (NFC on the wire, from a file, from a literal), so equal text
  is equal codepoints everywhere? Or does each text type compare canonically on its own?
- Which level owns it: Text, GraphemeText, or both, and what Blob keeps (bytes as they came).
- Whether a `normalize(t, form)` is wanted at all once the boundary rule exists; and the rust
  target's data for it (std has none: the `unicode-normalization` crate).

Came up in `text-should-normalize-so-slugs-keep-accented-letters`, where the bv board's slugs
were settled in the app with a table instead.

## Decision (2026-12-02; the user: "no opinion, do what feels right")

Text is NFC wherever it enters a program: a literal (at compile time), a message off the wire, a
file or a folder's names read as Text, the process's args and environment. So equal-looking text
is equal codepoints on every target, and Text and GraphemeText compare as they do. Blob keeps its
bytes as they came. Text goes out as it is held. Nearly all text is NFC already, so this rarely
changes a byte; APFS finds a file under either form of its name. Rust needs the
`unicode-normalization` crate. No `normalize(t, form)` until something wants another form.

Left to do here: the note (notes/), and the implementation filed in Inbox.
