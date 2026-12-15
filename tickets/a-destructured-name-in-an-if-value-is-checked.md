---
created: 2026-12-09
---
# A destructured name in an `if` value is checked

From the review of `the-checks-meet-no-unknown-type` (accepted 2026-12-09 with this follow-up).

```brevity
pair = () -> { return 1, "x" }
@go = (c Boolean) -> {
  a, b = pair()
  t Text = if (c) a else "n"
  return t
}
```

Compiles on js, erlang and rust, on `main` and on that branch. The same with a typed name,
`x Integer = 1` then `t Text = if (c) x else "n"`, is refused: "Cannot render Integer as Text — no
such rendering, so this 'as' can only fail" (the `as` lowering). A destructured name's slot type
doesn't reach that check; `t Text = a` and `t Text = a + 1` are refused since that ticket.

Want: refused as the typed name's case is. Probe the neighbours: a branch's block value, an
`else if`, a `return if`. Tests: compile errors beside `types/checks_meet_types.test.js`'s.

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. `checks_meet_types.test.js` refuses a destructured name bound directly, in an operand, a block and a lambda, never in an `if` value. Wants: `t Text = if (c) a else "n"` refused, and its neighbours (an `else if`, a braced branch, a `return if` under `: Text`).

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.
