---
created: 2026-12-10
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-list-cell-passed-as-the-one-arg-to-another-actor-goes-out-as-a-cons-list-on-js
---
# A List cell passed as the one arg to another actor goes out as a cons list on js

Found in `build-board-in-rust-and-profile-for-speed` (writing
`__tests__/functions/call_before_a_write_in_a_last_if.test.js`, which took an Integer instead).

```
use Svc = "svc"
xs *List[Text] = ["a", "b"]
@go = {
  n Integer = Svc.count(xs)
  return n
}
```

with `svc`'s `count` taking `List[Text]` (`args: [['%t', 'List', ['Text']]]`). On js the request is

```
op: [[{ head: 'a', tail: { head: 'b', tail: [] } }, []], 'count'], ty: [[['%t', 'List', ['Text']]]]
```

for `op: [['a', 'b'], 'count'], ty: [['%t', 'List', ['Text']]]`. The generated send is
`this.#_read(_bv_ans, [[this.#b_xs], "count"], "svc", [[["%t","List",["Text"]]]], ":go")`: the one
arg wrapped as a one-slot tuple, and the cell's list sent as it's held. The same with
`List.map(xs) (x Text) -> { x }` as the arg. Passing a local's value (an own call's reply, as
`__tests__/functions/own_call_as_send_arg.test.js` does) sends the plain list.

Not checked: erlang and rust for the same shape. Related: `a-one-slot-tuple-is-its-value-inside-each-runtime`.

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. No test passes a `*List[…]` cell, or a `List.map` of one, as a `use` service call's arg. Wants: one, asserting the op goes out as a plain List (`op: [[['a', 'b']], 'count'], ty: ['%t', 'List', ['Text', 'Text']]`).

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/a-list-cell-passed-as-the-one-arg-to-another-actor-goes-out-as-a-cons-list-on-js`, test
only: the fix is on `main` (Rechecked 2026-12-15).

- `functions/own_call_as_send_arg.test.js`, "a List cell, and a List function's value of it, go
  as the List they hold": `Svc.count(xs)` with `xs *List[Text]`, and `Svc.count(List.map(xs) (x
  Text) -> { x })`, each sent `op: { count: ['a', 'b'] }, ty: ['%t', 'List', ['Text', 'Text']]`;
  js, erlang, rust, browser.

### Probed

| Shape | `main` (e3078268) | branch |
|---|---|---|
| `Svc.count(xs)`, a List cell (ticket) | the plain List, all | the same, now tested |
| `Svc.count(List.map(xs) …)` | the plain List, all | the same, now tested |
