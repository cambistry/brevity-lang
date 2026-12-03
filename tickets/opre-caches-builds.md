---
created: 2026-12-02
---
# opre should reuse a build whose sources haven't changed

From `profile-the-bv-board`: of the bv board's 2.3 s `--print`, 1.55 s is opre compiling every `.bv` file on every launch (`opre/host.mjs` `buildFile`: no cache, and `extract` runs twice per file). Reuse `.opre-build/…/build.mjs` when the file, the documents of what it uses and the compiler are unchanged (a hash of them beside the build). Measure with `node kanban/profile-bv.mjs`.
