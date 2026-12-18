---
created: 2026-12-09
---
# A private function passed by name to an instance errors on erlang and rust

Found reviewing `a-function-value-passed-to-a-class-s-function-errors` (2026-12-09); on `main`
(0a644a70) and that branch (462e438c) alike.

```brevity
K = *{
  @f = (f () -> (Integer)) -> { return f() }
}
k = K()
helper = () : Integer -> { return 14 }
@byFnName = { return k.f(&helper) }
```

Js replies `14`. Erlang and rust reply `ex: { byFnName: 'error' }`. A local lambda by name
(`g = () -> 5`, `k.f(&g)`) replies on every target on the branch: only a file-level function
fails. Its address is presumably not one the instance's call translates (`bv_fn_down_`,
`bv_fn_down`: a lambda's arm), so it reaches the instance as `#<:helper>`.

Done when: the shape replies `14` on every target, with a runtime test; also from a class's
function passing its own private function.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a private function passed by name to an instance`

## Blocked

Waits on `rust-a-function-in-a-list-of-mixed-types-is-tagged-text` (Review) landing: on its branch
a function referenced by name is its address on erlang and rust (`#<:~helper>`, cc1f0d85); on
`main` erlang passes the bare op (`<<"~helper">>`), which only the actor holding it can read.
This ticket builds on that.

Probed (2026-12-18): `k.f(&helper)`, and a class's function passing its own private function
(`Bx = *() -> { own = () : Integer -> { return 15 }; @pass = { return k.f(&own) } }`):

| | `main` (2bfac507) | that branch |
|---|---|---|
| js | `14`; `15` | the same |
| erlang | `ex: error`, both | the same |
| rust | `ex: error`, both | the same |

Cause, on that branch: the address goes down to the instance as `#<:~helper>`, which the instance
reads as its own. A lambda's goes down parent-relative (`bv_fn_down_` erlang, `bv_fn_down` rust:
`#<:@0>` to `#<..:@0>`, by `bv_lambda_arm_`), so the instance's call comes back up to us; an own
function's isn't translated.

Next, once it lands: translate an own function's address on the way down as a lambda's is (the
actor has the function), both targets; the class case (a class's own private function, its
address relative to the class's actor); runtime tests on every target; the Probed table; the
full suite.

Also (2026-12-18, working `an-overload-that-reads-its-function-s-names-is-no-value`): an overload
in parens passed to an instance is a private function passed by name (`&g` is `&__clausesN`), and
fails the same way, kept by the instance and called later; js too here (`ex: error`), on `main`:

```brevity
term Held(fn: (Integer) -> (Integer))
Keeper = *{
  h *Held = Held(fn: (x Integer) -> 0)
  @keep! = (f (Integer) -> (Integer)) -> { h <- Held(fn: f) }
  @later = (x Integer) -> { return h.fn(x) }
}
keeper = Keeper()
@kept! = {
  g = ((x Integer) -> x - 1, else -> -1)
  keeper.keep!(&g)
}
@later = (x Integer) -> { return keeper.later(x) }
```

`kept!`, then `later(7)`: js `ex: error`; erlang and rust send `~__clauses0` bare. Want `6`, and the
same with a closure (`g` reading a param of `kept!`), with a test on every target.
