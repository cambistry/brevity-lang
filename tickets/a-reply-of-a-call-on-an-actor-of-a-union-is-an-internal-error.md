---
created: 2026-12-09
---
# A reply of a call on an actor of a union is an internal error

From the review of `erlang-a-param-of-an-actor-or-null-receives-null`.

```brevity
@Box = *{ @who = { return "public" } }
@Bin = *{ @who = { return "bin" } }
m = (b @Box | null) -> {
  if (b == null) { return "none" }
  return b.who()
}
either = (b @Box | @Bin) -> { return b.who() }
@go = { return m(@Box()) }
@goEither = { return either(@Bin()) }
```

Each function, in a script of its own, on js and erlang: `internal: a reply's value reached js
codegen with no type` (erlang the same, naming erlang). Rust compiles both. Not run on any target.

What does compile, on all three:

- `m` with its reply written (`(b @Box | null) : Text -> …`).
- `m` with a param that isn't a union (`(b @Box, n Integer)`, `if (n == 0) { return "none" }`
  then `return b.who()`).
- `either` with the call bound first (`t Text = b.who()`, `return t`).
- `return if (b == null) "none" else b.who()`, since
  `erlang-a-param-of-an-actor-or-null-receives-null`: `valueTypeOf` (src/validate.js) reads a
  call's receiver without its null.

Want: each is typed, or refused at the reply as any reply of no type is ("A reply's value has no
type"), never an internal error. A call on `@Box | @Bin` where both classes' `who` reply one type
is that type (notes/every-name-is-typed-2026-12-08.md: a call on an instance of a class here is
typed by its method's one reply); where they differ, the union. The guard's case: the forwarded
reply of `return b.who()` after a `return` in an `if` above it.

Tests: both functions, runtime, every target; the bound and typed forms beside them.

## Also (2026-12-09)

The same internal error, js and erlang, on `main` d051ea69, with the `if` as a public function's
last line (rust compiles it):

```brevity
@Box = *{ @who = { return "public" } }
@both = (b @Box | null) -> { if (b == null) "none" else b.who() }
```

From `a-call-on-a-nullable-actor-name-has-no-type-where-null-is-ruled-out`, which this ticket
covers. Tests: it too, given an instance and null.

## Note (2026-12-09)

Both cases are among `one-lookup-for-a-receiver-s-class`'s (To Do), which replaces the per-lookup
matching they fall through. Fixed there, this needs no fix of its own.

## Covered (2026-12-09)

By `one-lookup-for-a-receiver-s-class` (in Review): `guarded`, `either` and `both`, each a runtime
test on every target in `classes/receiver_class.test.js`, with the bound and typed forms.

## Blocked (2026-12-09)

Waits on `one-lookup-for-a-receiver-s-class` (in Review), which fixes and tests every case here.
Nothing of its own to do: once that lands, this is done (its tests are in
`classes/receiver_class.test.js`).

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it in full. Covered in `receiver_class.test.js` (`guarded`, `either`, `eitherBound`, `eitherTyped`, `differ`, `@both` given an instance). Wants: `@both` given null.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.
