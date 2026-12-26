---
created: 2026-12-26
---
# Front tests are named `*.front.test.js`

The user, 2026-12-26: every test of the `front` project (`__tests__/front/`, notes/front-end-tests-2026-12-22.md)
takes the extension `.front.test.js`, and the npm command(s) follow.

- Rename each `__tests__/front/**/*.test.js` to `*.front.test.js`; `helpers.js` is no test and keeps its name.
- `jest.config.js`: the `front` project matches `*.front.test.js`; the target projects pass it by its
  suffix, as `*.dom.test.js` is passed.
- The contract's test names (`src/tree_contract.js`) and every reference to a front test file follow.
- `npm run test:front` and the memory's test commands name the suffix.
