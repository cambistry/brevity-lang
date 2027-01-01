---
created: 2026-12-31
after: the-lowered-tree-marks-each-direct-call
---
# rust should call a marked call directly

A step of `optimize-and-or-inline-local-self-call-messages`.

Today: an own call on rust is `self_send` to `handle_op`, a match over every op, with JSON `Value` args, a `bv_as` per param and BigInt↔Value conversions; the bv board's local calls take ~360 ms (`own-function-calls-are-direct`).

Expect: each own function, lambda and closure the tree marks direct has a direct entry on rust, typed args in and values out, beside its `handle_op` arm, and a marked call uses it, keeping what `a-direct-call-keeps-what-a-message-means` (notes/local-calls-go-direct-2026-12-31.md) decides. The suite passes with the switch on and off; measured both ways.
