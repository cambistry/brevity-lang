---
created: 2026-12-07
---
# A merge of known shapes should compile to slots

From `spread-and-rest-build-a-changed-tuple` (landed 3f060c4f), whose review left the merge at
runtime for now, to revisit (notes/tuple-is-a-form-2026-12-07.md, Open).

Today: `(...a, ...b)`, `(...a, z: 3)` and a rest (`:k, ...rest = a`) are built at runtime (`merge`,
`rest` in each runtime; src/as_check.js lowers them), though the result's shape is settled at
compile time (`mergedShape`).

Expect: not decided. Where every part's shape is known, the result could be built slot by slot, as a
tuple written out is: the last of a repeated name chosen at compile time, as the note says. A
List's spread can't be (its length is a runtime fact), nor a part of unknown shape (a rest param,
a reply typed as no shape): those keep the runtime merge.

Decide: whether the runtime merge stays for the known case too (simpler, one path) or goes.

Done when: if it goes, tests on js, erlang and rust that a merge and a rest of known shapes reply as
before; the generated code is the change.
