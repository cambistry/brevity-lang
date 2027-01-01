---
created: 2026-12-31
after: js-calls-a-lambda-directly, rust-calls-a-direct-call-directly, erlang-calls-a-direct-call-directly
---
# Direct calls should be on by default

The last step of `optimize-and-or-inline-local-self-call-messages`.

Today: direct calls are behind a switch, off by default, the suite run both ways.

Expect:
- The switch on by default on every target, off by its env var or option, as `BREVITY_FLATTEN` is.
- A run of the suite with it off stays part of the full run (`npm run test`), the reference for what a direct call must keep.
- The bv board's and the web board's profiles, before and after, recorded in the epic's note.
