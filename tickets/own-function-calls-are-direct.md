---
created: 2026-12-02
after: the-lowered-tree-marks-each-direct-call
---
# js should call an own function directly where the tree marks it

A step of `optimize-and-or-inline-local-self-call-messages`. Split from `known-object-shapes-compile-to-slots` (the user, 2026-12-02: "Direct call optimization will be a separate epic").

Today: by its measurement, 60,000 local calls and 20,000 destructures take ~320 ms on js and ~360 ms on rust, ~7 ms on erlang. On js, ~70% of it is the message machinery an own call goes through as a message to self: `#selfSend`, `#dispatch`, `receive`, tag checks, `_bv_text_map`, `_bv_unwire_reply`; containers are ~15%. An attempt inside js codegen was rejected (`js-calls-a-local-function-directly`) and undone.

Expect:
- Each own function gets a direct entry on js (plain args in, plain values out) beside its dispatch arm, which stays for the wire, inherited and outer calls.
- A call the tree marks direct (`the-lowered-tree-marks-each-direct-call`) uses the direct entry; codegen decides nothing of which.
- What the call keeps is the rules' (`a-direct-call-keeps-what-a-message-means` (notes/local-calls-go-direct-2026-12-31.md)): the reply and its `ty`, the calling scope, a silent call's timing, a fault.
- The suite passes with the switch on and off; the bv board's and the web board's profiles (`node kanban/profile-bv.mjs`; site/board/ on a local mirror) measured both ways.
