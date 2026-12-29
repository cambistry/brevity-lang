---
created: 2026-12-17
---
# Design: rethink <-- and <||

Today: we get the signal to wait for a set or update completion from whether it is assigned.

<-- and <|| feel like an obscure way to force that wait.

Expect: not decided. I prefer `_ = x <- y`

But maybe we can come up with something more idiomatic and legible.

The tricky bit is that if <- and <| are, by default silent ops, how are we suddenly
insisting they be noisy?

The common feature is perhaps that they should, in the waiting case, return `self`

This suggests a category of optional-self-return-but-prefer-not-to functions.

Whatever those might look like!
