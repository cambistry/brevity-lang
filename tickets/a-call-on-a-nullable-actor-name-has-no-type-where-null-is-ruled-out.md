---
created: 2026-12-09
---
# A call on a nullable actor name has no type where null is ruled out

**Covered elsewhere (2026-12-09).** Since `erlang-a-param-of-an-actor-or-null-receives-null`
landed (d051ea69), `return if (b == null) "none" else b.who()` compiles with `@Box | null` and
`Actor | null`. The internal errors left (after a guard, the `if` as a public function's last line)
are on `a-reply-of-a-call-on-an-actor-of-a-union-is-an-internal-error` (Exterminate). Nothing is
left here: Won't Do is the user's call.

Found reviewing `erlang-a-param-of-an-actor-or-null-receives-null` against `main` 9eb71350
(after `no-type-is-a-compile-error-everywhere`'s "a reply's value has a type").

```brevity
@Box = *{ @who = { return "public" } }
maybe = (b @Box | null) -> { return if (b == null) "none" else b.who() }
@both = (b @Box | null) -> { if (b == null) "none" else b.who() }
@guarded = (b @Box | null) -> {
  if b == null { return "none" }
  return b.who()
}
```

Compiled on js, erlang and rust:

| Form | Result |
|---|---|
| `maybe` (and the same with `b Actor \| null`) | refused: "A reply's value has no type: nothing gives one" |
| `@both`, `@guarded` | js and erlang: "internal: a reply's value reached … codegen with no type"; rust compiles |
| `t Text = if (b == null) "none" else b.who()`, then `return t` | compiles |
| `(b @Box)`, `(b Actor)` with no `null` | compiles |

`b.who()` on a name of `@Box | null` gets no type, even where `b == null` is ruled out (an `if`'s
else, after a guard). The reply check refuses it in a `return`; the guard and last-line forms pass
the check and meet the codegen's internal error, a disagreement between the two.

Want: a call on a `@Box | null` or `Actor | null` name is typed as the call on its non-null member
where null is ruled out (the else of `b == null`, after a guard returning on it), as a plain `@Box`
name's is; the internal errors gone with it. Tests: the forms above reply `re: ['public']` given an
instance and `re: ['none']` given null, every target. `erlang-a-param-of-an-actor-or-null-receives-null`'s
tests and the public `@pub = (b @Box | null) -> …` case of
`rust-a-call-on-an-actor-as-an-if-s-branch-beside-a-literal-doesn-t-build` wait on this.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `an if of a call on a nullable actor, given an instance`
- `an if of a call on a nullable actor, given null`
- `program: a call on a nullable actor after a guard, given an instance`
- `program: a call on a nullable actor after a guard, given null`

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it in full. Covered: `maybe` (`public_class.test.js:139`, `packed_replies.test.js:102`), `@guarded` as a private function (`receiver_class.test.js:42`), `@both` given an instance (`receiver_class.test.js:48`). Wants: `@both` given null; `@guarded` as a public function.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.
