---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-instance-s-function-relays-a-callback-s-reply
---
# An instance's function relays a callback's reply

From the review of `a-callback-s-reply-is-awaited-wherever-it-s-a-function-s-value` (accepted
2026-12-09 with this follow-up).

```brevity
term R(Integer, f: () -> (Integer))
Holder = *{
  @call = (r R) -> { return r.f() }
}
@viaClass = (r R) -> {
  h = Holder()
  h.call(r)
}
```

Sent `{ op: [[[0, { f: '#<caller:cb>' }]], 'viaClass'], ty: [[':R']], from: 'caller' }`, every
target posts `op: 'cb'` to `caller:cb`. Rust then replies `re: [5]` to `caller` once the callback
answers 5. Js and erlang reply nothing: the callback's reply doesn't come back through the
instance's function to `@viaClass`. On `main` before that ticket, erlang didn't post the callback.

Want: `re: [5]`, `ty: ['Integer']` to `caller` on every target. Tests: beside
`packed_replies.test.js`'s "through a reference field of a positional param", every target.

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. No test passes a term whose callback field holds an outside address to an instance's function. Wants: one; the callback's reply goes to the post's `fr` (`:~Holder:1:call`), then the caller gets `re: 5, ty: 'Integer'`.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/an-instance-s-function-relays-a-callback-s-reply`, test only: the fix is on `main`
(Rechecked 2026-12-15).

- `classes/packed_replies.test.js`, "through a reference field of a param given to an instance's
  function: its reply relayed back": `@viaClass` posts `op: 'cb'` to `caller:cb` from
  `:~Holder:1:call`; the callback's `5`, sent there, comes back as `re: 5, ty: 'Integer'` to
  `caller`; js, erlang, rust, browser. (It edits the file
  `a-callback-s-reply-is-awaited-in-a-return-if-and-a-lambda-s-value` edits too, in another case:
  the second to land merges.)

### Probed

| Shape | `main` (e3078268) | branch |
|---|---|---|
| `h.call(r)`, the callback's reply relayed (ticket) | `5` to `caller`, all | the same, now tested |
