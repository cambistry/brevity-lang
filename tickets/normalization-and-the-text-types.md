---
created: 2026-12-02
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

## Blocked

A design discussion for the user. Leaning: text is NFC wherever it enters a program (a literal,
a message off the wire, a file read as Text), so equal text is equal codepoints on every target,
and Text and GraphemeText compare as they do now; Blob keeps bytes as they came. Swift compares
by canonical equivalence instead (at grapheme level), which costs every comparison; Raku
normalizes on the way in (NFG), as this leaning does. Rust then needs `unicode-normalization`,
as it would for any of these. A `normalize(t, form)` waits until something wants a form other
than NFC. Nothing built.
