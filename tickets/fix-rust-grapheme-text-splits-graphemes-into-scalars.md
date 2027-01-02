---
created: 2027-01-01
blocked: design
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

## Blocked

A question for the user (2027-01-01): **how does rust get grapheme clusters?**

Rust has no segmenter of its own. The generated crate's dependencies are the workspaces' `Cargo.toml`
(`rust/Cargo.toml`, `rust/w1`…`w7`, `wshapes`, `wprobe`). They already take `unicode-normalization`
for Text's normalizing. `unicode-segmentation` isn't in the local cargo cache, so the first build
downloads it from crates.io.

Options:
1. **Add `unicode-segmentation`** (leaning): `bv_graphemes` becomes `s.graphemes(true)`, UAX #29
   extended clusters, as `Intl.Segmenter` and `string:next_grapheme` give. It's one line in each
   workspace's `Cargo.toml`, plus a crate from the same maintainers as `unicode-normalization`.
2. **Our own segmenter:** UAX #29's rules and the Grapheme_Cluster_Break and Extended_Pictographic
   property tables, generated into the runtime. No new dependency, but a few thousand table entries to
   keep in step with Unicode versions.
3. **Defer:** rust keeps segmenting by scalar, and the difference stays documented.
