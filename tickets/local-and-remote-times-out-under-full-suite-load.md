---
created: 2026-12-08
---
# `local_and_remote` times out under full-suite load

`__tests__/classes/local_and_remote.test.js`, describe "a parent here, and in another file",
exceeds jest's 5000 ms default in a full `npm run test` run, intermittently, on the js target
(once on a branch changing only rust codegen, so nothing the js target reads). It passes alone,
on every target. Seen twice on 2026-12-08: it failed a landing of
`rust-a-construction-in-a-file-level-construction-s-args-doesn-t-build` and a readying of
`a-read-of-an-instance-s-public-cell-replies-untyped`, each green on rerun.

Each case compiles two files and runs them as local and remote (`expectLocalAndRemote`,
`__tests__/helpers.js`). Want: find what's slow (a compile per case that could be shared, the
remote's start-up), and make it fit the default; not a raised timeout alone.
