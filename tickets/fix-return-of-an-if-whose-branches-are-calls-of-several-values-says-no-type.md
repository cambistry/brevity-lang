---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-return-of-an-if-whose-branches-are-calls-of-several-values-says-no-type
---
# Fix: `return` of an `if` whose branches are calls of several values says "no type"

Follow-up of `no-type-is-a-compile-error-everywhere`, from its fourth review (2026-12-09).

Problem: the same `if` forwards as a function's whole value and is refused after `return`, with a
message that isn't its reason:

```brevity
pair = () -> { return 1, 2 }
@a = (n Integer) -> { if (n == 0) pair() else pair() }          \ compiles, forwards [1, 2]
@b = (n Integer) -> {
  if n == 0 { return pair() } else { return pair() }            \ compiles, forwards
}
@c = (n Integer) -> { return if (n == 0) pair() else pair() }   \ "A reply's value has no type: nothing gives one"
```

The same message for a lambda given to `List.map` whose value is a call of two values:

```brevity
pair = (x Integer) -> { return x, x }
@f = {
  xs List[Integer] = [1, 2]
  return List.map(xs, (x Integer) -> pair(x))
}
```

Compiled on js, erlang and rust (2026-12-09).

Expected: `@c` forwards as `@a` does (the note, `notes/every-name-is-typed-2026-12-08.md`: "each
branch of a tail if"), or is refused as one value ("'pair()' replies Integer, Integer, and this
takes one value"). The review leans forwarding; the user's to confirm. The `List.map` lambda takes
one value per element: the one-value message.

## Decided (the user, 2026-12-09): it forwards

"Yes it forwards. … Call and return arguments have the same tuple shape, and feed directly into
each other." `@c` forwards each branch's whole reply, as `@a` does (the note,
`notes/every-name-is-typed-2026-12-08.md`, says so in the user's words).

## Done

- `return if (c) f() else g()` is the `if` whose branches return each value
  (`lowerReturnedIfs`, src/validate.js, before the reply checks): each branch's call forwards its
  whole reply, as the same `if` does as a function's last line. In an `else if` chain and from a
  guard alike. Only where a branch calls an own function that doesn't reply one value: any other
  `if` is one value either way, and lowered, a branch's call of no known reply type (`b.who()` on
  an `Actor`) would lose the type the other branch gives the whole.
- A map's or a reduce's function gives one value per element: a call of several values there is
  refused with the one-value message (`markCallValues`' `givenValues`), in place of "A reply's
  value has no type"; a typed bind of the map (`ys List[Integer] = List.map(…)`) compiled before
  and is refused too.
- Tests in `functions/forwarded_reply.test.js`, every target: a returned `if` on each branch, in an
  `else if`, from a guard; compile tests of the map and the reduce.

## From review (2026-12-09)

Accepted. The shapes `lowerReturnedIfs` doesn't reach (a branch that isn't a direct call of the
actor's own function) are on `one-answer-to-what-a-call-replies` (To Do).
