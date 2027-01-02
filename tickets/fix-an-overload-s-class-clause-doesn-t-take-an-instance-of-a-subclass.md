---
created: 2026-12-30
branch: t/fix-an-overload-s-class-clause-doesn-t-take-an-instance-of-a-subclass
---
# Fix: an overload's class clause doesn't take an instance of a subclass

From the review of `fix-a-pipe-s-condition-clause-beside-a-send-to-an-instance-fails-as-it-runs`
(2026-12-30), which tags an instance by its maker's address (`:~D`). On `main` (748ed2e87) and
`t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
D = (n Integer) -> *{ @a = { return n } }
E = D ^ *{ @b = { return 2 } }
g = (y D) -> y.a()
g << (n Integer) -> n
@sub = {
  e = E(4)
  return g(e)
}
```

```
→ { id: '1', op: 'sub', fr: 'c' }
js      ← { id: '1', ex: { sub: 'error' }, to: 'c' }
erlang  ← { id: '1', ex: { sub: 'error' }, to: 'c' }
rust    ← { id: '1', re: null, ty: 'Integer', to: 'c' }
```

Expect: the `D` clause takes an `E`, as a `D` param does, and the call replies 4 on every target. Which
clause it is, the front end decides.

Tests: a runtime test, every target, in `functions/clauses_taking_an_instance.test.js`.

## Done

Commit 4cc5c5dcd on `t/fix-an-overload-s-class-clause-doesn-t-take-an-instance-of-a-subclass`.

- **Cause:** a clause's guard matches an arg's tag against its param's, from `paramTag` (src/codegen/enc_names.js, shared by the three targets): `:~D` alone. An E's tag is `:~E`, so the D clause refused it and the call fell through: an error on js and erlang, `null` on rust.
- **Fix:** src/class_params.js, a front-end pass after `typeCarried`, gives a param whose type is one of the file's classes with subclasses its `family`: the class first, then every class made from it, through every generation (contract `Param.family`). `paramTag` reads it as the union of their makers' tags, `["%or", ":~D", ":~E"]`, which each target's matcher already reads. Rust also checks an in-process arg's class by its handle (`c == "d"`, `genValueCondition` in handlers.js); it now takes any name in the family. js checks `instanceof D`, which an E is. Erlang passes with the union alone (its value check not read).
- The D clause takes an E because the clauses are tried in the order they're written. A more specific E clause after it would never be reached, as for any overload whose first clause covers the next.
- **Tests:** `clauses_taking_an_instance.test.js` gains `E` and `@sub` (every target). `__tests__/front/classes/class_params.front.test.js`: D's family through two generations, E's, and K's (none).

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `g(E(4))`, main | error | error | null |
| `g(E(4))`, `g(D(5))`, `g(6)`, branch | 4, 5, 6 | same | same |
| `clauses_taking_an_instance\|overload\|subclass`, 4 targets; front; js; erlang and rust `classes/\|functions/\|types/` | 20498, 6050, 5137, 6802 passed, shuffled | | |

## Sent back from review (2027-01-02)

A class's handler overload called on an instance still fails on erlang: the untagged path checks `bv_pid_of_class_(Arg, <<"start_internal_d">>)`, a class check that doesn't read `family` (rust's `valueFit` was extended).
```brevity
D = (n Integer) -> *{ @a = { return n } }
E = D ^ *{ @b = { return 2 } }
B = () -> *{
  @o = (y D) -> y.a()
  @o << (n Integer) -> n
}
@he = {
  b = B()
  return b.o(E(4))
}
```
```
→ { id: '2', op: 'he', fr: 'c' }
← main, js and erlang: { id: '2', ex: { he: 'error' }, to: 'c' }
← branch, js and rust: { id: '2', re: 4, ty: 'Integer', to: 'c' }
← branch, erlang:      { id: '2', ex: { he: 'error' }, to: 'c' }
```

Before readying again:
1. Erlang's class check for an instance handler's clause reads the class's family, as the other paths do.
2. A test of the program above, on every target.
