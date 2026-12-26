---
name: testing description: How to run tests (scoping, full suite, one at a time, jest flag trap, rust cache/workspaces) and how to write them metadata: type: feedback
---

## Running
- **Iterate** with js only: `--selectProjects=js --testPathPattern=<pattern>`. A front-end rule's tests are `front`'s (`npm run test:front`). Add rust or erlang when their codegen changed, and browser/dom when browser code changed.
- **Trap:** always use the `=` form. In `--selectProjects js path`, the flag swallows the path, so the whole suite runs.
- **Before reporting done,** run the full js project (`--selectProjects=js`) as a smoke test, then `npm run test` (front, js, erlang, rust, dom, browser, then wire and the board, each in a run of its own, unshuffled since their tests build on one another; the board's builds and runs it on every target). The browser project is the js target run in a page, through the same front end (`src/compile_ast.js`): it runs every shared test, so it's in the suite. Scoped js runs miss cross-target failures.
- **The full suite is for compiler and target changes only.** Board work (`kanban/board.mjs`, its tests) runs `npm run test:board`. A test-config change is checked with `--listTests` per project, never a full run.
- **A test-only branch runs only its tests** (2026-12-06): one changing nothing but test files and their fixtures (and what no test reads). Each changed test runs on every project that runs it: a shared `__tests__/` file on js, erlang, rust and browser; a `*.front.test.js` under front; `__tests__/wire/` under wire; the board's under board. E.g. `jest --no-coverage --selectProjects js erlang rust browser --testPathPattern=__tests__/syntax/use_bang && jest --no-coverage --selectProjects wire --testPathPattern=__tests__/wire/use_bang`. It applies to readying, refreshing and landing alike: the scripts don't choose it yet, so pass it as their `--test`.
- **Run one test process at a time,** background runs included. Parallel runs hang, and every checkout's runs share the `w{N}` workspaces (src/build_root.js), so two at once poison the cache. Every jest run takes a machine-wide lock (`~/.cache/brevity/test.lock`, `__tests__/test_lock.js`): a second waits, saying who holds it. A wait message means another session is testing; don't kill it.
- If the user says they're running the suite, don't start one.
- Never run tests to answer a status or "where did I leave off?" question. Use git log and notes.
- **Report faithfully.** Fix every failure.

## Never hide a failure
- No per-target skipping by any mechanism: describe guards, `excludeTests` in `jest.json`, ignore patterns, file naming, or early returns. A feature on one target leaves the others red; that red is the port's to-do list. Say "breaks other targets; port pending" in the commit.
- The one exception: a capability a target lacks by design. The target names it in `lacks` in its `jest.json` (the browser: `fs`, no file system), and the tests that need it are named for it (`*.fs.test.js`), so each exclusion says why. A new capability gets its own suffix. The lacking target keeps a plain test that the capability's forms are compile errors there. A port not yet done is never a lack.
- Never drop or withhold a test because it exposes a bug, even an unrelated one. Keep it, and fix the bug or report the failure.

## Rust
- The rust cache (`.cache/rust/cache/` in the main checkout, every worktree's) self-invalidates (keyed by code hash, swept by mtime), so don't clear it as a routine step. Suspect it only when results are inexplicable, and ask before deleting.
- **Watch its size** (2026-12-18): it reached 8.3 GB (8,300 files) with 5 GB free, and the machine hung (Chrome quit to free space). Its expiry is known to leak (no age-out; entries without a test file are kept for ever). Keep an eye on it, don't fix it unasked: check `du -sh .cache` (in the main checkout) and `df -h /` before every full-suite or `report:shapes` run, and with under 5 GB free, tell the user before running (2026-12-18). Above that, run.
- Scratch builds use a scratchpad `CARGO_TARGET_DIR`, never a runner's workspace's `target`. That once cached wrong binaries.
- Replies from other programs, or `unhandled` from code that works by hand, mean a polluted workspace or cache.

## Writing tests
- **A front-end rule is a `front` test** (notes/front-end-tests-2026-12-22.md): named `*.front.test.js`, in `__tests__/front/`: the source compiled to the lowered tree (`compileTree`, `__tests__/front/helpers.js`) and its nodes checked by their contract (`printContract`), never a snapshot of the tree. Run once, not once a target.
- Read a neighbouring test in the same directory first and match it. Models: `__tests__/keywords/self_as.test.js`, `core_types/structure.test.js`.
- Write a function's return type in its header (`(…) : T`) only where its reply can't be inferred. A named return's type takes the colon: `: (ack: Text)`.
- One script per describe, and one or two runtime describes per file. Each script is a Rust build, so fold cases into the script.
- Use `__tests__/helpers.js` (`expectBehavior`, `createActor`, `expectActorBehavior`, `compileActor`) directly. No in-file wrappers, step builders or assertion helpers.
- Each `it` is a literal step, `expectBehavior(script, { input }, { output })`, matching the exact reply. Use `objectContaining` only for fields that really vary.
- This applies to multi-actor and wire tests too: no `ask`/`network` wrappers, no asserting on `posts` or `net.external`.
- No `\n`-escaped Brevity in test source.
- Compile errors: `expect(() => compileSource(...)).toThrow(...)`, one source per case. State rules, not lists of bad spellings.
- **The reply-shape matrix is transitional** (2026-12-19): `reply_shapes.js`, its matrix tests and `report:shapes` are a scaffold for the large refactor, to be mostly removed for targeted tests on edges subject to regression (`retire-the-reply-shape-matrix-for-targeted-tests`). Don't grow its machinery; a fix's test goes beside its neighbours as a targeted test, not as a new matrix row.
