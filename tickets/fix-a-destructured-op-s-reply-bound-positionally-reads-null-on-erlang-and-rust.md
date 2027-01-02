---
created: 2027-01-01
after: fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply
---
# Fix: a destructured op's reply of two values, bound positionally, reads null on erlang and rust

Found probing `fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply`; `main` has it too.

Problem: an op destructured from its use, replying two values, bound to two names:

```brevity
use :ft = "/s"
@mTwo = (s Text) -> {
  x, k = ft(s, "b")
  return k
}
```

with `/s`'s document `{ public: { ft: [{ args: ['Text', 'Text'], re: ['Text', 'Integer'], writes: false }] } }`,
given `{ re: ['a', 2], ty: ['Text', 'Integer'] }`, replies `ex: { mTwo: 'as Text: got null' }` on erlang
and rust. js and the browser reply `re: 2, ty: 'Integer'`. The same bind of `S.ft(s, "b")` (the
dependency's op called dotted) replies `2` on every target. On erlang the destructure reads each slot by
its name (`bv_kw_get_(Key, element(2, …))`, `genDestructureAssign`, src/codegen/erlang/statements.js),
so a positional one finds nothing.

Expect: `x, k = ft(s, "b")` binds `x` to `"a"` and `k` to `2` on every target, as the dotted call does.
