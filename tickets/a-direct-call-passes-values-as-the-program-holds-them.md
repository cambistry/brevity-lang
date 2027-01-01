---
created: 2027-01-01
---
# A direct call passes values as the program holds them, and a never-waits callee is called without await

A follow-up of `own-function-calls-are-direct` (parent `optimize-and-or-inline-local-self-call-messages`; notes/local-calls-go-direct-2026-12-31.md decisions 1 and 2; notes/messages-in-a-runtime-carry-values-as-held-2027-01-01.md, Follows).

Today: on js, a direct call still makes its message's args and reply transforms: the `ty` from its tags, Text escaping (`_bv_text_map` / `_bv_text_esc`), and `_bv_unwire_reply` with its `_ty`. It is `await`ed, even where the tree marks the callee never-waits (`mayWait`). At the mid-point profile (the parent's `## Profiles`), Text escaping and mapping is 16.6% of js's CPU under keys (`_bv_text_unesc` 11.4%) and `#_direct` 8.0%, the largest costs a direct call still carries. The transforms stay because the round trip isn't the identity. `_bv_tagged` and then `_bv_unwire_reply` give a List of one back as its element, and cells come back as an array. So passing values plainly would change what the program holds.

Expect:
- The normalisation is the wire form's, not a value's (messages-in-a-runtime-carry-values-as-held: a value inside the runtime is as the program holds it, and only the edge encodes). Where a callee reads Wire, it gets those fields alone (local-calls-go-direct decision 2).
- A direct call passes its args and takes its reply as the program holds them, with no escaping or unwiring. The reply's `ty` is the tree's.
- A call to a never-waits callee is a plain call, with no `await` and no promise (decision 1). The caller's turn is unchanged.
- js profiled before and after, as the parent's `## Profiles` does.
