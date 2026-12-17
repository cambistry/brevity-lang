---
created: 2026-12-17
---
# rethink <-- and <||

We get the signal to wait for a set or update completion from whether it is assigned.

<-- and <|| feel like an obscure way to force that wait. I prefer `_ = x <- y`

But maybe we can come up with something more idiomatic and legible.

The tricky bit is that if <- and <| are, by default silent ops, how are we suddenly
insisting they be noisy?

The common feature is perhaps that we want them, in the waiting case, to return `self`

This suggests a category of optional-self-return-but-prefer-not-to functions.

Whatever those might look like!
