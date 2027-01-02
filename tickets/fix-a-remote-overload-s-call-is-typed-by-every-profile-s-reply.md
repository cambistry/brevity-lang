---
created: 2027-01-01
branch: t/fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply
---
# Fix: a call of a remote overloaded op is typed by every profile's reply, not the one it matches

Found probing `the-type-forms-take-the-equals-prefix`; `main` has it too.

Problem: a remote op with two profiles, `(Integer) -> (Integer)` and `(Text, Text) -> (Text, Integer)`:

```brevity
use S = "/services/s"
@one = () -> S.f(1)
```

with `S`'s document `{ public: { f: ["=f", { args: "Integer", re: "Integer", writes: false }, { args: ["=", "Text", "Text"], re: ["=", "Text", "Integer"], writes: false }] } }`
is refused: `'S.f()' gives several values, standing alone as the reply`. The call's reply is typed as the union of
both profiles' replies, `(Integer) | (Text, Integer)`; `return ...S.f(1)` compiles and replies that union.

Expect: a call takes the reply of the profile its args match, as a call of an own overload does: `S.f(1)` replies
`Integer`, and `@one` compiles.
