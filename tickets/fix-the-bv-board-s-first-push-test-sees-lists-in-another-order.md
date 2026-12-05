---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/af844ec891f2b634def78f8c70bdb3c566775435
---
# Fix: the bv board's sync test "a first push makes origin's branch" sees lists in another order

Intermittent on `main` (0c7ac07d): about one full `npm run test:board` in three or four, never when
`kanban/bv/__tests__/sync.test.js` runs alone. `kanban/bv/__tests__/sync.test.js:136`:

    expect([atOrigin('lists/inbox'), atOrigin('lists/todo')]).toEqual(['beta', 'alpha\ngamma']);

received `['alpha\nbeta', 'gamma']`: origin holds a move as it was before the keypress the test
made, or a later one. The test waits only for `lists/todo` to be non-empty at origin
(`until(() => atOrigin('lists/todo') !== '')`), so it can read origin between two pushes. Find
whether the board pushes a list state twice (a sync racing the move), and make the test wait for
the state it expects, or the board push once.
