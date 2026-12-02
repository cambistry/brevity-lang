---
created: 2026-12-01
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

## Blocked (2026-12-01)

Waits on the user: what types an element.

**Done (WIP on `t/an-element-s-address-reply-is-typed-and-a-hole-read-while-waiting-is-tested`):**
part 2. `class_reactive_hole.test.js` "a hole is read while the element's $new waits": the host
reads `:~Box:1:make:@0` before answering the `$new`, and the instance answers; green on js,
erlang and rust. (The hole's address is `:~Box:1:make:@0`, not `:~Box:1`.)

**The question (part 1):** an element's reply is untagged on every target, even forwarded whole
(`return b.make()`), because nothing types the element statically: `Scene`'s document says `node`
returns `Anything`, so only the `$new` reply's runtime `ty` could say what it is.

- **A, my leaning:** an element is typed by the host class that makes it. `use :node = "Scene"`
  makes `<node>` an instance of `Scene:node`, tagged `Scene:node`, as File's `$new` replies
  `ty: ['File']`. Static, so the same on every target: `@make`'s reply is tagged, and
  `return b.make()` forwards it tagged (markForwardedReplies). The test's `$new` reply gains
  `ty: ['Scene:node']`.
- **B:** carry the `$new` reply's `ty` at runtime to the handler's reply. Easy on js; erlang and
  rust carry no reply tags today (`a-forwarded-reply-of-a-union-is-tagged-by-its-value`).

Either way the test's `@made` (`el = b.make(); return el`) binds the element untyped first, so its
reply stays untagged until `an-untyped-bind-of-a-call-takes-its-known-type` is decided; under A
the test could forward instead (`return b.make()`).

**Next:** with the answer, type elements (A) or carry the tag (B), set the expectations, full
suite, land.
