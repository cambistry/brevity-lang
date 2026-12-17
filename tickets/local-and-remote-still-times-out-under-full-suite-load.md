---
created: 2026-12-17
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
