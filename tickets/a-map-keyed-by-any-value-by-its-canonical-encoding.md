---
created: 2026-12-26
---
# A Map should be keyed by any value, by its canonical encoding

notes/map-and-collection-literals-2026-12-26.md, "Keys". From `map-type-package`, which builds
Text and Integer keys first.

Today: (once `map-type-package` lands) a Map's key is a Text or an Integer.

Expect:
- Any value but an address as a key, by one canonical encoding on every target: the kind part of
  the key (`"1"`, `1`, `1.0` three keys); a number its normalized lexeme (a JS BigInt or Number
  alike, a Decimal's scale trimmed, as `_bv_eq` compares); a List its elements in order; a term
  its type and fields sorted.
- Each target's native map from the encoding to the key and the value: JS
  `Map<string, [k, v]>`, Rust `HashMap<String, (Value, Value)>` or `BTreeMap`, an Erlang map on
  the binary. Which a Map takes, lowered once in the front end.
- Float keys decided (the note's Open): refused, or matched by their lexeme.
- Runtime tests on every target: a fresh `[1, 2]` finds an entry keyed by another `[1, 2]`, across
  the wire too.
