---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/15c3eb1ffebfb9bcb371bd8e7099903bf64df6ba
---
# opre should reuse a build whose inputs haven't changed

Today: `opre run` builds every `.bv` file of the app on every launch (`buildFile`,
`opre/host.mjs:128`): it compiles each to js and writes it under `<app>/.opre-build/`. For the
board (`kanban/bv`, five files) a build takes about 0.9 s, about 0.2 s of it loading the compiler,
and comes before the first screen.

Want: a launch reuses a file's build when nothing it was built from has changed, so an unchanged
app starts without compiling.

A file's build depends on:
- its source;
- the interfaces of the actors it uses (a `.bv` dependency's service, an `.mjs` actor's
  `document`): a dependency whose body changed but whose interface didn't leaves it valid;
- the compiler itself (`src/`), which changes often in this repo.

Decide: the key. A hash of the source, the dependencies' interfaces and the compiler, kept beside
the build, as `rust/cache/` keys by code hash. Hashing the compiler's files on each launch must
stay cheaper than the compile it saves; measure it.

Keep: warnings. A reused build still reports the warnings its compile gave, so store them with it.

Done when: a second launch of an unchanged app compiles nothing, any change to a file, to an
interface it uses or to the compiler rebuilds what it affects, and `npm run test:board` is green.
