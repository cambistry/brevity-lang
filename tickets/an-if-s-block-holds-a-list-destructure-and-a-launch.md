---
created: 2026-12-03
commit: https://github.com/cambistry/brevity-lang/commit/d2ad321fb1a7fb4ade1fd0939296efe68b0feebc
---
# An `if`'s block should hold a list destructure and a launch

Split from `a-loop-is-written-in-an-if-s-block`. Validation refuses these two in an `if`'s
block, because no target runs them there (`checkIfBlockStatements`, `src/validate.js`):

- a list destructure, `[a, b] = xs`: "An 'if' block can't hold a list destructure '[a, b] = …'";
- a launch of the actor's own function, `@tick...`: "An 'if' block can't hold a launch 'f...'".

Both run in a function's body. Want: both run in an `if`'s block on js, erlang and rust (the
body's generators exist: js and rust `ListDestructure`, erlang `genListDestructure`, each
target's `LaunchStatement`), the refusal removed, and the tests in
`__tests__/keywords/repeat_in_if.test.js` turned into runtime ones.
