---
created: 2027-01-02
branch: t/fix-rust-a-lambda-s-param-is-typed-as-another-function-s-param-of-its-name
---
# Fix: a lambda's param is typed as another function's param of its name

Found working `fix-rust-repointing-a-class-s-union-cell-holding-an-actor-then-reading-it-doesn-t-build`
(2027-01-02). On `main` (d105e0bb2).

Problem:

```brevity
@a = (x Integer) -> { return x + 1 }
@b = (v Anything) -> {
  f = (x Anything) -> {
    n Integer = x
    return n
  }
  return f(v)
}
```

```
→ { id: '1', op: { b: 4 }, ty: 'Integer', fr: 'c' }
js, erlang  ← { id: '1', re: 4, ty: 'Integer', to: 'c' }
rust        doesn't build: error[E0308]: mismatched types: `let n: BigInt = x.clone();` expected `BigInt`, found `Value`
```

`@a`'s `x Integer` reaches the lambda's `x Anything`: rust reads it as a BigInt, and the bind, for a
value held as `Anything`, as no check. Renaming either `x` builds.

Expect: rust builds it and replies 4; a lambda's param is typed by its own declaration. Which type a
name has is the front end's (each param's `typeEnc`), not a table by name.

Tests: a runtime test, every target, beside the lambda cases of `__tests__/types/held_actor_as.test.js`.

## Done

Commit c59bbc2e9 on `t/fix-rust-a-lambda-s-param-is-typed-as-another-function-s-param-of-its-name`.

- **Cause:** not rust's. src/as_check.js holds one table of locals' types (`localTypes`) for the whole pass, read first in `holderOf` (`localTypes.get(name) ?? e.ty ?? …`). `@a`'s param check (`checkParams`, made after its visit) set `x` → `Integer` there, and every later function's `x` took it: `n Integer = x` of a lambda's `x Anything` was bound as is, unchecked, on every target. js and erlang passed the value through (a Text `"s"` replied as the Integer; an actor replied as itself, `ty: ':~One'`), and rust didn't build. Title retitled: every target's.
- **Fix:** the table is saved and put back around each function and lambda, and its params' names are cleared in it while it's visited. Front end, one rule.
- **Filed:** `fix-rust-a-lambda-s-failed-check-reaches-its-caller-as-its-message-not-as-error` (Exterminate): with the check in place, a lambda's failed check replies `error` on js and erlang (notes/session-2026-11-01-as-renders-or-fails.md) and its message on rust, on `main` too, without the leak. So the test observes the check by an actor asked, not a failure.
- **Test:** `__tests__/types/param_types_scoped.test.js` (a file of its own: `held_actor_as.test.js` is on two branches in Review): `@inLambda`, a lambda's `x Anything` holding a `One`, asked for `Integer` → 1; `@later(4)` → 5; `@a(1)` → 2.

### Probed

| Case | js | erlang | rust | browser |
|---|---|---|---|---|
| ticket's `b(4)`, main → branch | 4 → 4 | 4 → 4 | E0308 → 4 | (test) |
| `b("s")`, main → branch | "s" as Integer → `error` | same | E0308 → `as Integer: got Text` (filed) | not probed |
| `@inLambda` (an actor), main → branch | the actor, `ty: ':~One'` → 1 | same | doesn't build → 1 | (test) |
| `param_types_scoped\|held_actor_as\|type_coercion`, 4 targets; front; js | 252, 6048, 5137 passed, shuffled | | | |
