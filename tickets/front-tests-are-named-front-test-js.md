---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/front-tests-are-named-front-test-js
---
# Front tests are named `*.front.test.js`

The user, 2026-12-26: every test of the `front` project (`__tests__/front/`, notes/front-end-tests-2026-12-22.md)
takes the extension `.front.test.js`, and the npm command(s) follow.

- Rename each `__tests__/front/**/*.test.js` to `*.front.test.js`; `helpers.js` is no test and keeps its name.
- `jest.config.js`: the `front` project matches `*.front.test.js`; the target projects pass it by its
  suffix, as `*.dom.test.js` is passed.
- The contract's test names (`src/tree_contract.js`) and every reference to a front test file follow.
- `npm run test:front` and the memory's test commands name the suffix.

## Done

- Each `__tests__/front/**/*.test.js` renamed `*.front.test.js` (197; `helpers.js` is no test).
- `jest.config.js`: the `front` project matches `**/__tests__/**/*.front.test.js`; the target projects and
  `dom` pass the suffix by an ignore pattern, as `*.dom.test.js` is passed. `__tests__/front/` left `OWN_SUITES`:
  the suffix decides, so a test misnamed there runs on the targets, where it shows, never nowhere.
- `src/tree_contract.js`: the contract's 17 test names take the suffix; each names a file that exists.
- Links to front tests in `__tests__/*/index.md` and `wire/README.md` follow, each resolving. `notes/` is left as written.
- `memory/testing.md`: the front test's lines name the suffix.
- npm: `test:front` and `test` select the `front` project by name, and the project its files by suffix; neither changed.
- Follow-up filed: `a-refresh-runs-the-front-tests` (top of To Do), a gap on `main` before this.

### Probed

No language shape changes: the branch renames test files and the config that finds them. The check, per
memory/testing.md for a test-config change, is `--listTests` per project (no test run, the user's word,
2026-12-26): `front` lists every `*.front.test.js` and nothing else; js, erlang, rust, browser, dom, wire and
board list none of them.

| Project | `main` | branch |
|---|---|---|
| front | 197 (`__tests__/front/`) | 197, all `*.front.test.js` |
| js, erlang, rust, browser, dom, wire, board | no front test | no front test |
