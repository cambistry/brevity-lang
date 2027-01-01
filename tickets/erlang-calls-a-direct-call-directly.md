---
created: 2026-12-31
after: the-lowered-tree-marks-each-direct-call
---
# erlang should call a marked call directly

A step of `optimize-and-or-inline-local-self-call-messages`.

Today: an own call on erlang is `self_send` (src/codegen/erlang/expressions.js), ~7 ms for the bv board's 60,000 local calls, so its cost is small; but where it decides for itself which calls are local it decides a shared rule in one codegen (notes/codegen-decides-nothing-2026-12-22.md).

Expect: erlang reads the tree's mark for which calls go direct, and calls those as plain functions, keeping what `a-direct-call-keeps-what-a-message-means` (notes/local-calls-go-direct-2026-12-31.md) decides; a decision of its own about it is removed. The suite passes with the switch on and off.
