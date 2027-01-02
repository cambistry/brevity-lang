---
created: 2026-12-30
branch: t/fix-a-call-on-self-held-by-a-name-or-passed-as-an-arg-in-its-own-class-fails
---
# Fix: a call on self held by a name or passed as an arg, in its own class, fails on js and erlang

From the review of `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class` (2026-12-30). On `main`
(748ed2e87) and `t/a-held-actor-is-reached-wherever-it-is-held` alike.

Problem:

```brevity
Box = () -> *{
  @me = {
    s Box = self
    return s.get()
  }
  @go = { return peek(self) }
  @get = { return 7 }
}
peek = (b Box) -> b.get()
@named = { return Box().me() }
@passed = { return Box().go() }
```

```
→ { id: '1', op: 'named', fr: 'c' }
js, erlang  ← { id: '1', ex: { named: 'error' }, to: 'c' }
rust        ← { id: '1', re: 7, ty: 'Integer', to: 'c' }
→ { id: '2', op: 'passed', fr: 'c' }
js, erlang  ← { id: '2', ex: { passed: 'error' }, to: 'c' }
rust        ← { id: '2', re: 7, ty: 'Integer', to: 'c' }
```

Expect: both reply 7 on every target.

Tests: a runtime test, every target, beside `classes/public_class.test.js`.

## Done

Commit 3ad955951 on `t/fix-a-call-on-self-held-by-a-name-or-passed-as-an-arg-in-its-own-class-fails`.

- **Cause:** js and erlang hold `self` in a class's function as `#<:>`, the instance's own address, which the actor it is replied to translates (js `mine` in `#childSend`, erlang `bv_swap_self_`). It wasn't translated in two places. (1) Held by a name, a call on it (`s.get()`) went to `#<:>` as an address: out on js (`#send`), and to a pid that isn't one on erlang (`bv_child_call_`). (2) Passed up as an arg (`peek(self)`, the file's function), the enclosing actor read `#<:>` as itself. Rust holds an instance's handle (`box/1`), so it worked.
- **Fix, js** (src/codegen/javascript/classes.js): `#childSend` and `#childFire` take a target of `#<:>` as `this`, and an op's args going to another actor in process carry `this` for our `#<:>` (`#_selfOut`), as the actor holding us holds us. Only a value holding one is copied, with a List's `_ty`. A first version copied every arg and dropped `_ty`, which failed three js tests.
- **Fix, erlang** (preambles.js): `bv_child_call_(<<"#<:>">>, …)` answers the call here (`bv_answer_own_op_`). `outer_self_send` swaps our `#<:>` in its args for our pid (`bv_swap_self_` walks `{bv_arg, …}`), as the file holds an instance.
- **Not changed:** on erlang, `self` passed down to an actor the instance holds isn't swapped; that path wasn't probed. js swaps both ways. **Structure:** each runtime translates its own representation of `self`; no shared rule was decided in a codegen.
- **Tests:** `__tests__/classes/self_held_in_its_class.test.js` (every target): held by a name, passed to the file's function, passed to a lambda of the class's own.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `@named`, `@passed`, main | error, error | error, error | 7, 7 |
| `@named`, `@passed`, branch | 7, 7 | same | same |
| `self` to a lambda in the class; `s` held twice, then passed | 7; 14 | same | same |
| `self_held_in_its_class\|public_class`, 4 targets; js; erlang project | 388, 5139, 5139 passed, shuffled | | |

## Sent back from review (2027-01-02)

The ticket's two cases and the lambda case reply 7 on every target, but "passed as an arg" still fails elsewhere in the same path:
```brevity
Peek = () -> *{
  @look = (b Box) -> b.get()
}
Box = () -> *{
  p = Peek()
  @down = { return p.look(self) }
  @inList = { return firstOf([self]) }
  @get = { return 7 }
}
firstOf = (l List[Box]) -> (l[0] as Box).get()
@down = { return Box().down() }
@inList = { return Box().inList() }
```
| → | main | branch js | branch erlang | branch rust |
|---|---|---|---|---|
| `{ id: '1', op: 'down', fr: 'c' }` | error (js, erlang) | `re: 7` | `ex: { down: 'error' }` | `re: 7` |
| `{ id: '2', op: 'inList', fr: 'c' }` | error (js, erlang) | `ex: { inList: 'error' }` | `re: 7` | `re: 7` |

The Done section says erlang's `down` direction wasn't swapped.

Before readying again:
1. `self` passed as an arg to another instance's function replies on erlang.
2. `self` in a List passed as an arg replies on js.
3. Tests of `down` and `inList`, on every target.
