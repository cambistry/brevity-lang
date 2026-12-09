---
created: 2026-12-09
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

## Blocked (2026-12-09)

Waits on one question: **`@c`, `return if (n == 0) pair() else pair()`: forward, or refuse as
one value?**

- (a) Forward, as `@a`'s tail `if` and `@b`'s returns do: each branch's whole reply passes on
  (`[1, 2]`, typed `Integer, Integer`). The note's rules point here: "a reply of one call is that
  call's reply", "a reply of varying arity forwards each path's", "each branch of a tail if".
- (b) Refuse: a `return`'s `if` is one value, "'pair()' replies Integer, Integer, and this takes
  one value"; `@a` and `@b` keep forwarding.

Leaning (a): `return e` and a tail `e` read the same everywhere else.

Done (on `t/fix-return-of-an-if-whose-branches-are-calls-of-several-values-says-no-type`,
`WIP:` commit): a map's or a reduce's function gives one value per element, so a call of several
values there is refused with the one-value message (`markCallValues`' `givenValues`,
src/validate.js), in place of "A reply's value has no type"; a typed bind of the map
(`ys List[Integer] = List.map(…)`) compiled before and is refused too. Tests in
`functions/forwarded_reply.test.js`: map and reduce.

Next: on (a), lower a `return`'s `if` whose branches are calls as the tail `if` is (each branch's
reply forwarded: `markFunctionValues`/`returnTailCall` in src/as_check.js treat the tail);
runtime tests on every target. On (b), the one-value check meets a `return`'s `IfExpr` branches
(`oneValue` per branch) and a compile test.

## Response to blocker

Yes it forwards. How do I get you to understand tuple behavior better? Call and return arguments
have the same tuple shape, and feed directly into each other.
