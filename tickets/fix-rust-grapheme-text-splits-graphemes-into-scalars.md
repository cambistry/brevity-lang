---
created: 2027-01-01
---
# Fix: rust's grapheme Text splits a grapheme into its scalars

Problem: rust's `bv_graphemes` (`src/codegen/rust/program.js`) cuts a value at each scalar, not each grapheme cluster: its own comment says it stands in for the `unicode-segmentation` crate. Every grapheme Text method built on it (`size`, `first`, `last`, `reverse`, `slice`, `take`, `from`, `at`, `index_of`, and `split` and `replace` on an empty pattern) counts a combining mark as a grapheme of its own on rust. js (`Intl.Segmenter`) and erlang (`string:next_grapheme`) keep it with its base:

```brevity
@f = {
  g *GraphemeText = "ax\u{301}"
  return g.split("")
}
```

js and erlang reply `["a","x\u{301}"]`; rust replies `["a","x","\u{301}"]`.

Expect: rust segments a grapheme Text into grapheme clusters as js and erlang do, with a test on every target of a combining mark (and a flag or ZWJ sequence) through `size`, `at`, `reverse` and an empty-pattern `split`. Found by `fix-an-empty-text-pattern-fails-on-erlang`, whose tests keep to graphemes of one scalar.
