---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/750ac9378ff77f3c30287b4e064ac8a10be85701
---
# Rust's open Object should be a sorted vector of pairs

Fifth of the Object model's tickets (`notes/object-model-2026-12-02.md`). Independent of
`known-object-shapes-compile-to-slots`; after `an-object-s-names-are-sorted-and-unique`.

Today: `struct BvObject { positional: Vec<Value>, named: Map<String, Value> }`
(`src/codegen/rust/types.js:117`). `serde_json::Map` is a `BTreeMap`: each Object allocates tree
nodes, and each name is a heap `String`, though names written in the source are known when
compiling.

Want: `named` is a `Vec<(Name, Value)>` kept sorted by name, with unique names, `Name` a
`Cow<'static, str>` so a name from the source is borrowed, not copied. Lookup scans or searches
it. The wire form is unchanged.

Done when: the Rust target uses it everywhere an Object's names are read or written, and the full
suite is green.
