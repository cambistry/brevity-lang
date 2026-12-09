---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/local-and-remote-times-out-under-full-suite-load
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

## Done

- What's slow: the compiles. Each case compiles three sources (the local, the parent, the child
  against the parent's interface), ~150–210 ms each on js, and the five cases compile the same
  three again: ~450 ms a case alone, 2.6 s the file; under full-suite load, past 5 s.
- The js runner (src/codegen/javascript/index.js) caches the compiled text by source and options
  (`compiledJs`), per worker; each `createActor` still imports a fresh module and spawns, since
  the runner's `createActor` differs from `compileActor().spawn()` (a construction that waits or
  fails). A repeat compile drops to ~20 ms; the file's later cases to ~200–260 ms, the file to
  ~1.5 s. No timeout raised.
- Erlang and rust compile per `createActor` in their VMs (an erlang module a compile, a rust
  binary already cached by its code's hash); the timeout seen was js only.
