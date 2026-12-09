---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-param-of-an-actor-or-null-receives-null
---
# Erlang: a param of an actor or null receives null

From the review of `an-instance-passed-to-an-actor-param`.

```brevity
@Box = *{ @who = { return "public" } }
maybe = (b @Box | null) -> { return if (b == null) "none" else b.who() }
@go = { return maybe(@Box()) }
```

js replies `re: ['public']`; erlang `re: [null]`. The same with `(b Actor | null)`, which compiles
since `an-instance-passed-to-an-actor-param`. On `main` before it, `@Box | null` failed the same
way.

The param arrives as the instance's address, and `mayHoldBuiltActor`
(src/codegen/erlang/statements.js) turns it back into the process only for a param of no type,
`Actor` or a class name exactly: a union holding one of them isn't. Want: a union whose members
include `Actor` or one of our classes is read as they are (`bv_held_pid_`).

Also: `mayHoldBuiltActor` sits between `genTyBody`'s comment and `genTyBody`; the comment reads
as the helper's. Move it.

Tests: `public_class.test.js` "passing an actor to a function": `@Box | null` and `Actor | null`
params, given an instance and given null, every target.

## Done

- `mayHoldBuiltActor` (src/codegen/erlang/statements.js) reads a union's members: a param of
  `@Box | null` or `Actor | null` is turned back into the process, a value of another member
  passed as it is. Moved above `genTyBody`'s comment.
- A private function's positional param with a default (a nullable param defaults to null) is read
  as an actor too (src/codegen/erlang/program.js); the handler path did already.
- The ticket's case still replied null after that: a call on an actor as a branch of an `if`
  value wasn't unwrapped, whatever the param's type (`if (true) b.who() else "x"` with `b @Box`
  too). `genIfBranch` (src/codegen/erlang/expressions.js) takes the one value of a branch whose
  code is a packed reply, as it does a plain function call's.
- Tests in `__tests__/classes/public_class.test.js` "passing an actor to a function": `@Box | null`
  and `Actor | null`, given an instance and null; the named form; one held in a local.
- Rust didn't build the named and held-in-a-local cases: a call on an actor as an `if`'s branch
  beside a literal. Filed as `rust-a-call-on-an-actor-as-an-if-s-branch-beside-a-literal-doesn-t-build`
  and fixed here, its cases among this ticket's tests: a branch's call takes its reply's one value
  (`rustBranchValue`, src/codegen/rust/expressions.js), and an untyped `if` holding one is a
  `Value`.
- Tests also: a call on the actor as an `if`'s branch (bound, in an `else if`, ending a block), and
  a public function's `@Box | null` param.
- Refreshed onto `main` (2026-12-09), whose reply typing ("A reply's value has a type") refused
  the ticket's own case on every target: a call through a `@Box | null` or `Actor | null` name had
  no type, `valueTypeOf` (src/validate.js) matching the receiver's type against a class or `Actor`
  exactly. It reads the receiver without its null. This ticket's tests cover it.
- Left, filed as `a-reply-of-a-call-on-an-actor-of-a-union-is-an-internal-error` (Exterminate): a
  call on the param replied after a guard's `return`, and on `@Box | @Bin`, are internal errors on
  js and erlang, on `main` as here.
