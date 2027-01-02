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

## Done

A call of a documented op takes the reply of the profiles its args reach, picked as an own overload's
call is (`reachedOf`, src/typing.js, shared with the own-overload path): a dependency's op called dotted
(`S.f(1)`) and one destructured from its use (`use :f = "/s"`, `f(1)`).

Probing found a destructured op's call failing on erlang whatever its profiles (`main` too): its reply
was packed untyped (`bv_untyped_pack`). Fixed here, since the ticket's shape runs through it:
- The front end gives a member call its reply's tag (`replyAs` on a member `FunctionCallExpr`,
  src/slot_tags.js; contract and printer updated).
- Erlang reads the reply by that tag, a Tuple bind keeping it whole, as the dotted call's bind does,
  and sends through `bv_wire_out_`, as every other send does.

Not changed: an instance's overloaded function and a documented class's inherited op. Both are
already typed by the clause reached, by the paths they take; each was probed (`v Integer`, on `main`
and the branch).

Tests:
- `__tests__/types/typed_uses_of_replies.test.js`: a second describe, with one value alone, a typed
  bind, two values spread, and the destructured op. It fails on `main` and passes on js, erlang, rust
  and browser.
- `__tests__/front/types/call_reply_types.front.test.js`: each call's type by contract.
- `__tests__/front/values/slot_tags.front.test.js`: a member call's `replyAs`, and none for a union.
- `__tests__/front/contract.front.test.js`: `FunctionCallExpr.replyAs`.

### Probed

On `main`, the one-profile ops (`fi`, `ft`) stood in for compiling and running, since the overloaded
op didn't compile there. Replies are for `4` answered `5`, or `"a"` answered `["a", 2]`.

| Shape | `main` (overloaded), js/erlang/rust | branch, compiles | branch runs: js / erlang / rust | `main` runs (one-profile), js / erlang / rust |
|---|---|---|---|---|
| handler, bare `S.f(n)` | several values | ok | 5 / 5 / 5 | same |
| typed bind `v Integer = S.f(n)` | 1 or 2 values | ok | 5 / 5 / 5 | same |
| untyped bind, `v + 1` | 1 or 2 values | ok | 6 / 6 / 6 | same |
| named reply `r: S.f(n)` | 1 or 2 values | ok | `{r:5}` ×3 | same |
| guard `if … { return S.f(n) }` | several values | ok | 5 ×3 | same |
| in arithmetic | 1 or 2 values | ok | 6 ×3 | same |
| in a lambda | several values | ok | 5 ×3 | same |
| file-level function | several values | ok | 5 ×3 | same |
| a class's function, on its instance | several values | ok | 5 ×3 | same |
| two values spread `...S.f(s, "b")` | ok | ok | `["a",2]` ×3 | same |
| two values bound `x, k = S.f(…)` | `k` untyped | ok | 2 ×3 | same |
| destructured op, bare `f(n)` | several values | ok | 5 / 5 / 5 | 5 / **error** / 5 (fixed here) |
| destructured op, typed bind | 1 or 2 values | ok | 5 ×3 | same |
| destructured op, two bound | `k` untyped | ok | 2 / **null** / **null** | same: filed `fix-a-destructured-op-s-reply-bound-positionally-reads-null-on-erlang-and-rust` |
| destructured op, in a lambda | several values | ok | 5 / 5 / **error** | same: filed `fix-a-destructured-op-called-in-a-lambda-errors-on-rust` |
| two values standing alone | refused | refused (right) | | |
| `v Integer` bound to the Text profile | refused | refused (right) | | |

Not probed: named args (neither profile takes one), a rest param's profile, and a profile a value head
reaches partly.
