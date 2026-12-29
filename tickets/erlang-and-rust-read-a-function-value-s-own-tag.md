---
created: 2026-12-24
---
# Fix: Erlang and rust don't read a function value's own tag

Follow-up of `the-lowered-tree-carries-each-slot-s-wire-tag` (2026-12-24).

Problem: a reply slot holding a function value, declared with a reply wider than the value's
(`(f () -> (Anything)) -> f`), is tagged `{ kind: 'fn', tag, members }` on the tree
(src/slot_tags.js): the value's own tag, else the declared one. js reads the value's own (`_bvFn`'s
`ty`), which is right; erlang and rust hold a function value as its address and keep no tag with it,
so they read `members` off the value, as a union's, and send `Text` or no tag
(`a-function-value-in-a-slot-declared-wider-goes-out-untagged`, its tables).

Expect: on erlang and rust, a function value's tag read at run time from the program's table of
function values (`ast.arms`, each row's `ty`, and each declared function's `valueTy`), by its
address, a rooted instance's by its class's row; the `fn` kind emitted so, as js does. The
shapes in `a-function-value-in-a-slot-declared-wider-goes-out-untagged` reply
`ty: ['%f', { re: ['Integer'], writes: false }]` on every target, with a runtime test beside
`__tests__/cam/instance_function_values.test.js`.

## Closed (2026-12-29)

Merged into `erlang-doesn-t-read-a-function-value-s-own-type`, `rust-doesn-t-read-a-function-value-s-own-type`.
