---
created: 2026-05-19
---
# Map type (package?)

Design: notes/vocabulary-refactor-2026-05-15.md §6.

Is this supported universally and consistently enough across target languages to make it a built-in primitive? Likely, yes, even if implementations differ.

Want: a hash-keyed lookup primitive, distinct from Object: O(1) lookup, content-keyed (the BLAKE3 hash of the key's JCS canonical form decides equivalence), so a fresh `{a: 1}` finds an entry keyed by another `{a: 1}`, across the wire too. Compiles to JS Map, Rust HashMap, Erlang map.

Delivered through the library mechanism (`how-do-libraries-work-such-as-for-array-map`). Done when it exists on js, rust and erlang with core_types tests.

## From `no-tuple-in-the-typer-codegen-runtimes-or-wire`'s review (2026-12-23)

The user: the DOM document's `data` arg (`data-*` attributes, any names, any values) is a `Map`
once `Map` exists. It is written today as a run of slots, `optionalOf(intern([REST_RUN]))`
(`src/codegen/browser/dom_documents.js`), `Tuple` renamed: making it `Map[Text, …]` removes one
of the run's last uses (`a-reply-held-whole-is-typed-by-what-its-source-says`).
