---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-call-on-an-actor-as-an-if-s-branch-beside-a-literal-doesn-t-build
---
# Rust: a call on an actor as an `if`'s branch beside a literal doesn't build

Found on `erlang-a-param-of-an-actor-or-null-receives-null`.

```brevity
@Box = *{ @who = { return "public" } }
bound = (b @Box) -> {
  t Text = if (true) b.who() else "x"
  return t
}
chained = (b @Box, n Integer) -> { return if (n == 0) "zero" else if (n == 1) b.who() else "many" }
@pub = (b @Box | null) -> { return if (b == null) "none" else b.who() }
@a = { return bound(@Box()) }
@b = { return chained(@Box(), 1) }
@viaPub = { return @pub(@Box()) }
```

Each, in a script of its own, fails cargo: `` `if` and `else` have incompatible types ``, the call's
branch a `Value` (`self.bv_held_send(…)`, unwrapped by nothing) and the literal's a `&str`. A
block branch ending in the call (`if true { u Text = "y"; b.who() } else { "x" }`) fails the same
way. Js and erlang reply `re: ['public']` for each. `maybeBox` in
`__tests__/classes/public_class.test.js` (`if (b == null) "none" else b.who()` in a private
function) builds and runs.

Want: the call's branch is its reply's one value, of the branch's type, as erlang's
`genIfBranch` reads it. Tests: the cases above on every target.

## Done

- Rust: a branch whose value is a call on an actor takes its reply's one value (`rustBranchValue`,
  src/codegen/rust/expressions.js), read as the `if`'s type; an `if` holding one with no type given
  is a `Value`; a typed bind in a block branch reads it the same way. Taken from
  `erlang-a-param-of-an-actor-or-null-receives-null` (its commit "Rust: a call on an actor as an
  if's branch is its reply's one value"), which can't land as it is: on `main` its own case no
  longer compiles.
- Erlang: `genIfBranch` (src/codegen/erlang/expressions.js) takes the one value of a branch whose
  code is a packed reply; the `else if` case replied `null` without it. The same hunk is on that
  branch.
- Tests in `__tests__/classes/packed_replies.test.js`, every target: bound from an `if`, in an
  `else if`, ending a block branch, an untyped bind at handler level, a function's last line, a
  public function's `return`.
- The ticket's `@pub` with `b @Box | null` waits on `a-call-on-a-nullable-actor-name-has-no-type-where-null-is-ruled-out`
  (To Do): on `main`, a call on a nullable actor name has no type, so the form is refused before
  codegen. Its test here is the same function with `b @Box`.
