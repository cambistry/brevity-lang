---
created: 2026-12-06
---
# Questioning (c <- n)...

That ellipsis doesn't appear to associate close enough to the call. It looks like the assigment is made and the ACK awaited
and THEN discarded as irrelevant. I'd like to be talking into it, but looks a little off.

Maybe there is a sense in which the silence "percolates"?

`c <- n...` seems right out to me, appearing to associate to n.

But I suppose ... must have fairly low precedence, since nothing can come after it! Maybe this is actually correct?

## Decision (the user, 2026-12-07)

`c <- n` is one-way; `c <-- n` writes and waits for the ack (`c <| f` / `c <|| f` for an update).
A write's value comes with its ack, so `_ = c <- n` waits too. `(c <- n)...` and `c <- n...` are
dropped: `...` belongs to call syntax and doesn't reach into parens. Design in
`notes/writes-are-one-way-2026-12-07.md`. Built by `writes-are-one-way-and-waits-to-waits`.
