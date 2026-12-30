---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-a-pipe-s-condition-clause-beside-a-send-to-an-instance-fails-as-it-runs
---
# Fix: a pipe's condition clause beside a clause sending to an instance fails as it runs

Problem: on js and erlang (main at a2e511fa6 and before), each call replies `ex: 'error'`, the
condition true or false. Without the condition clause, or with an Integer's `y + 1` beside it,
it's right.

```brevity
D = (n Integer) -> *{ @a = { return n } }
@named = (k Integer) -> {
  d D = D(k)
  r Integer = d |> ((k > 5) -> 0
    (y D) -> y.a())
  return r
}
```

`@named(3)` and `@named(9)` reply `ex: { named: 'error' }`. The condition clause's lowering
(src/clause_lists.js) copies the next clause's body under its decline, its head named
`__clause0_0`; the send there is the likely fault.

Expect: `@named(3)` replies 3, `@named(9)` replies 0, on every target.

## Done

The send under the decline was not the fault. Any overload chosen by its args' types refused an
instance of one of the file's classes: the call tagged it with the class's name (`D`), and the
clause's param expects its maker's address (`:~D`). A named overload, `g = (y D) -> …`
`g << (n Integer) -> n`, failed as well.

- The front end tags an instance of a class of the file by its maker's address. `typeTag`
  (src/codegen/enc_names.js) asks `expectedTag` (src/actor_values.js), the rule a param's tag
  already used. Front expectations in `values/slot_tags` and `functions/call_to` now read `:~Box`.
- rust: a class param's in-process check passed any value that was not a string, so `g(1)` ran
  the `D` clause and replied null. An Integer is no actor now (src/codegen/rust/handlers.js
  `valueFit`).
- erlang: a clause whose tail is a call on an instance forwards the reply as a spread, and it
  replied the pair `{[4], []}` where a local caller reads one value. A forwarded reply of one
  positional value, tagged, is that value now (src/codegen/erlang/program.js `forwardedReply`).
  `h = (y D) -> y.a()` then `h(d) + 1` failed alone before this.
- Test: `__tests__/functions/clauses_taking_an_instance.test.js` (in a pipe beside a condition
  clause, in a typed pipe, in a named overload called with both).

For review: the rust and erlang changes are per-target reply forms, not a shared rule. erlang
deciding "one forwarded value is that value" reads the front end's `forwardFields`.
