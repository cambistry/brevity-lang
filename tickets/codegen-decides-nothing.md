---
created: 2026-12-28
children: codegen-decides-nothing-inventory-and-its-check, ty-is-the-one-type-field, a-bind-is-one-node-its-type-always-set, codegen-reads-a-param-s-and-a-bind-s-type-from-its-binding, the-receiver-lookups-still-matching-one-type, a-typed-bind-of-a-held-actor-is-lowered-once, one-answer-to-what-a-call-replies, validate-s-body-checks-read-ty, the-front-end-types-once, the-lowered-tree-names-each-call-s-kind, the-lowered-tree-names-each-function-value-s-arm, a-closure-construction-is-one-node, the-lowered-tree-carries-each-slot-s-wire-tag, the-lowered-tree-carries-each-arg-s-and-cell-s-wire-tag, the-call-predicates-over-to-are-shared-by-every-target, a-body-s-trailing-statement-as-its-value-is-decided-once, the-tree-carries-each-node-s-sending-scope-and-each-actor-s-root-path, retire-the-reply-shape-matrix-for-targeted-tests, codegen-s-refusals-are-the-front-end-s, the-js-codegen-sends-every-call-by-its-to, the-erlang-codegen-sends-every-call-by-its-to, the-rust-codegen-sends-every-call-by-its-to, every-bind-takes-one-path, the-tree-contract-and-its-check, the-codegen-check-counts-every-anything-and-namespace-calls, declared-marks-only-a-written-type, the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag
---
# Codegen should decide nothing

The umbrella over the restructure in notes/codegen-decides-nothing-2026-12-22.md. Its children are the work.

Today: each target's codegen still decides some of the shared rules for itself.

Expect: each shared rule (a type, a wire tag, an address's arm, a capture's place) decided once, in the front end, into the lowered tree. Codegen emits what the tree says.
