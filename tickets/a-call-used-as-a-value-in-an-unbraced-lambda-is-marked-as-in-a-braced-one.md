---
created: 2026-12-14
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-used-as-a-value-in-an-unbraced-lambda-is-marked-as-in-a-braced-one
---
# A call used as a value in an unbraced lambda is marked as in a braced one

Follow-up of `the-bv-board-builds-and-runs-on-rust` (its review).

That ticket made `markFunctionValues` (src/type_infer.js) walk into a lambda, so a call used as a
value there (an operand, an arg) is marked one value and erlang unpacks its reply, as in a
function's body. It walks only a lambda whose body is a braced list of statements: a lambda written
`-> expr` is skipped, and its generated erlang is the same as `main`'s before the fix, which
compared the packed reply with the literal and replied "many".

```brevity
use Carry = "/carry"
@each = (ks List[Text]) -> List.map(ks) (k Text) -> if (Carry.keyed(k) == 1) "one" else "many"
```

| Form | `main` erlang | after the board ticket |
|---|---|---|
| `(k Text) -> { if (Carry.keyed(k) == 1) "one" else "many" }` | packed, "many" | unpacked |
| `(k Text) -> if (Carry.keyed(k) == 1) "one" else "many"` | packed | unchanged |

Want: an unbraced lambda's expression walked as a braced lambda's body is (its value the tail, each
value it uses one). Tests on every target, run: the shape above, and a lambda local `w = () -> …`,
beside `__tests__/types/typed_uses_of_replies.test.js`'s map case.

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. `typed_uses_of_replies.test.js` tests only the braced lambda. Wants: the unbraced map lambda and a lambda local (`w = () -> if (Carry.keyed(k) == 1) "one" else "many"`), each replying "one".

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/a-call-used-as-a-value-in-an-unbraced-lambda-is-marked-as-in-a-braced-one`, test only: the
fix is on `main` (Rechecked 2026-12-15).

- `types/typed_uses_of_replies.test.js`, "compared with a literal in an unbraced map function, and
  in a lambda local": `List.map(ks) (k Text) -> if (Carry.keyed(k) == 1) "one" else "many"` and
  `w = () -> if (Carry.keyed(k) == 1) "one" else "many"`, `w()`, each replying `"one"` for a
  reply of `1`; js, erlang, rust, browser.

### Probed

| Shape | `main` (e3078268) | branch |
|---|---|---|
| the unbraced map lambda (ticket) | `"one"`, all | the same, now tested |
| a lambda local `w = () -> if …`, `w()` | `"one"`, all | the same, now tested |
