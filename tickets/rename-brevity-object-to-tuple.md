---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rename-brevity-object-to-tuple
---
# Rename Brevity::Object to Tuple

## Decision (2026-12-06, the user)

From `what-to-call-the-object-type`: the name is Tuple (labelled tuples' precedent). One name
everywhere a person or another service sees it: the type (`o Tuple`), the constructor
(`Tuple(1, k: 2)`), the namespace (`Tuple.put`, `Tuple.get`, `Tuple.has`, …), errors, docs, and
the wire tag (`ty: ['Tuple']`), on every target and opre together. `Object` then fails as any
unknown name does (no message of its own). Internal names stay (`BvObject`, `ObjectConstructor`,
`bv_object_*`). Whether computed-key `put`/`get` move to Map stays open on
`what-to-call-the-object-type`.
