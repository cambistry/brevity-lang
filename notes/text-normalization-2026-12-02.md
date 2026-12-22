# Text normalization — 2026-12-02

Decided in `normalization-and-the-text-types` (the user: no opinion; this is the call taken).

## The problem

A character can be written in more than one sequence of codepoints: `é` as one (U+00E9) or as
`e` and a combining acute (U+0065 U+0301). A reader sees one text; Brevity sees two. As Text
(codepoints) they differ in size (1 and 2) and are unequal; as GraphemeText both have size 1,
yet `==`, `contains` and `index_of` still disagree.

## Decision: NFC where text enters a program

Text is put in NFC (composed) wherever it enters a program:
- a literal, at compile time;
- a message off the wire (the runtime's unescape, notes/plover-text-and-addresses-2026-11-27.md);
- a file read as Text, and a folder's names (File and Dir);
- the process's args and environment.

Text and GraphemeText then compare as they do: equal-looking text is equal codepoints, on every
target. Text goes out as it is held. Blob keeps its bytes as they came, so a program that must
keep a file's exact bytes reads it as Blob.

## Why

- Nearly all text is NFC already (keyboards, most files, the web), so normalizing rarely changes
  a byte, and the cost is paid once per text, not per comparison.
- The other way, comparing canonically (Swift's String, at grapheme level), keeps bytes as they
  came but costs every comparison, search and hash, on all three targets.
- APFS finds a file under either form of its name, so a name normalized on the way in still
  opens its file.

## Targets

js: `normalize('NFC')`. erlang: `unicode:characters_to_nfc_binary`. rust: std has none; the
`unicode-normalization` crate (`nfc()`), a new dependency of every workspace.

## Not decided

No `normalize(t, form)` until something wants a form other than NFC. A key or slug that should
match text typed without accents is the app's own folding (the bv board's slugs:
`kanban/bv/model/tickets.bv`, a table).

## Implemented

- A literal: the lexer puts each piece of text in NFC once its escapes are decoded
  (`"e\u{301}"` is `"é"`), fenced and quoted text and XML text included.
- A message's Text: each target's unescape of Text off the wire (`_bv_text_unesc`,
  `bv_text_unesc_`, `bv_text_unesc`) gives NFC. A Blob is never unescaped, so it keeps its bytes.
- A file read as Text, a folder's names, the process's args and environment reach a program as
  tagged Text in a reply from the host's File, Dir and Process, so they are put in NFC there,
  by the same unescape.
- Rust uses the `unicode-normalization` crate (`nfc()`).
