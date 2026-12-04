---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/5d8504976ec5cc1df6754554b847cdb431441d29
---
# An element's address should reply typed, and a hole read while its `$new` waits should be tested

Follow-up to `an-element-s-value-is-its-address-on-every-target` (`e3616f53`, its code in
`1d85d5ac`), from review.

1. **The reply is untyped.** In `__tests__/xml/class_reactive_hole.test.js`, "the element's value
   is the address its $new's reply names" expects `{ id: 'a', re: ['#<Scene:node:1>'], to: 'c' }`:
   an address returned with no `ty` (`notes/untyped-messages-are-suspect-2026-11-27.md`). The
   `$new`'s reply in the test carries none either; the host's reply should say the element's
   type, and the handler's reply should carry it on. Fix the generated reply on every target, and
   the test's expectations with it.
2. **The read while waiting is untested.** `1d85d5ac` says that on erlang, while an element's
   `$new` waits, a request to an instance of ours (`:~Box:1`) is answered: the host reading a
   reactive hole of the element it's making. In both tests the host replies to the `$new` before
   it reads the hole, so that path never runs. Add a case where the host reads the hole
   (`{ op: '@0', to: ':~Box:1', from: 'Scene' }`) before it answers the `$new`, on every target.

Done when both tests pass on js, erlang and rust, the reply carrying its `ty`.

## Decision (2026-12-01, the user)

An element's type is the return type its host's document gives the factory function (`node`
in `Scene`'s document), and that is the reply type of the function that makes it (`@make`).
If the document says `Anything`, `Anything` is what propagates. The same on every target.

Done before the decision (WIP on the branch): part 2, the host reading `:~Box:1:make:@0` while
the `$new` waits, green on js, erlang and rust.

Left: type the element from the document; set the expectations. The test's `@made` binds the
element untyped first (`el = b.make()`), which `an-untyped-bind-of-a-call-takes-its-known-type`
governs.
