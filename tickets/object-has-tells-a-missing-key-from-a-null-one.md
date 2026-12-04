---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/4b3ba64621e4da3f52ff1d6a701b7a24e1677349
---
# `Object.has(o, k)` should tell a missing key from one holding `null`

From `review-a-missing-key-reads-null` (decided 2026-12-01). A built-in's `[]` reads `null` for a
missing key, so `o[k]` can't tell "absent" from "present and `null`". With typed generics
(`Object[Integer]`, `List[Text]`) no slot holds `null` and the two can't be confused; this is for
the rare `Object[T | null]` that needs the difference.

Want: `Object.has(o, k)` → `Boolean`, true when `o` has a field named `k` (Text), whatever its
value, `null` included; positional fields by Integer index as `o[i]` reads them. It's the first
function of an `Object` namespace (`__tests__/core_types/methods.md` lists none), documented
there. js, erlang and rust, with tests: a present key, a missing key, a key holding `null`.

A List needs none: `i < List.size(xs)` (and `i >= 0`) says whether an index is there.
`List.contains` is by value, not index. `Map.has` comes with the Map type
(`map-type-package`).

Note: `Object.has` compiles today, wrongly: `object-namespace-calls-compile-to-the-host-s-object`.
