---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/28868f35307c0b8a3e77f7140ca68b1ccdaaf1b6
---
# An extensionless use path that resolves to one actor should be tested

Follow-up to `6ccd4def` (opre: a use path names an actor with or without its extension).

`__tests__/opre/build/build.test.js` tests a path with an extension (found, and `names no
actor`) and an extensionless path naming two actors. An extensionless path's success isn't
tested there. The messaging, run and files fixtures rely on it (`"./greeter"`, `"/greeter"`,
`"../counter"`, `"./ender"`, `"./writer"`), but each resolves to a lone `.mjs` and none of
those tests is about resolution.

Add `resolveActor` cases to `build.test.js`, beside the existing ones, with small fixtures:

1. An extensionless path names the one file of that name: a `.bv` (no `.mjs` beside it).
2. An extensionless path names a folder's `main` (`resolveFolderRoot` via `resolveActor`).
3. An extensionless path that matches nothing: `'./x' names no actor: no x.bv or x.mjs, and
   no folder x with a main`.

Done when the three cases pass (`--selectProjects=js --testPathPattern=opre/build`), then the
full suite.

## Rejected 2026-12-02

testing
