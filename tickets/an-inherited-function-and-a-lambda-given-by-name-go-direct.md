---
created: 2026-12-31
---
# An inherited function in the same actor, and a lambda given by name, should go direct where fixed

A follow-up of `the-lowered-tree-marks-each-direct-call` (notes/local-calls-go-direct-2026-12-31.md decision 5).

Today: src/direct_calls.js leaves two kinds of call with a fixed target as messages:
- a call of a function a lower layer answers (`forwards`, src/call_to.js), even when that layer is in the program and is part of the same actor (`Over = Box ^ *{ … }` calling Box's `k`, which nothing redeclares). Only one from a class known by its document must stay a message;
- a List function given a function-bound local by name (`over(xs, f)`, not `&f`), whose value is the lambda it was bound to.

Expect: both marked direct where the target is fixed, with front tests of each beside the ones in `__tests__/front/functions/direct_calls.front.test.js`; a class-block parent (a separate actor, reached by delegation) stays a message.
