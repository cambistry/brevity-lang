---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/local-and-remote-still-times-out-under-full-suite-load
---
# `local_and_remote` still times out under full-suite load

`local-and-remote-times-out-under-full-suite-load` (Done, fb8f8212) cached repeat compiles, but
the file's first case still compiles its three sources: ~1 s alone on js. Under a five-project
`npm run test` it passes 5 s: it failed four of five readying runs of
`overloads-are-tuples-b-the-semantics` on 2026-12-17 (js only, a different case each time,
whichever ran first; each passes alone, under every failing seed).

Same on `main` (d24d2b16): with the 8 cores oversubscribed (24 `yes`), the first case takes
5075 ms on `main`, 5455 ms on the branch; the rest ~1 s on both.

## Work

- Make the first case fit too: the three compiles shared across the file (built once, before
  the cases), or a cheaper compile. Not a raised timeout alone, as the first ticket said.

## Done

- The file's three sources are compiled once in a `beforeAll` (`compileLocalAndRemote`,
  `__tests__/helpers.js`, beside `expectLocalAndRemote`, which shares its run of the pair), so
  the first case finds them in the target's cache as the rest do. No case's timeout raised; the
  hook has its own (120 s).
- Under the same load as above (24 `yes` on 8 cores), the first case: 5075 ms on `main`, 1226 ms
  here; the rest ~1 s.
- `__tests__/classes/local_and_remote.test.js` and `__tests__/operators/pipe.test.js` (the other
  `expectLocalAndRemote` user): 13/13 on js, erlang, rust and browser.

### Probed

A test-only change: no compiler shape to probe. Timed under load, `main` beside the branch
(above); run on every project that runs the two files.
