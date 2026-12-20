---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-file-function-reading-a-file-level-name-passed-in-a-handler-to-another-actor-goes-out-untyped
---
# A file function reading a file-level name, passed in a handler to another actor, goes out untyped

Follow-up of `a-function-passed-to-another-file-actor-is-refused-unhandled` (accepted
2026-12-19). That branch calls a file actor's function back across the app's actors, passed in
the body or in a handler. Passed in a handler, a function reading any file-level name goes out
with `ty: null`, and the other actor refuses it, on every target:

```brevity
\ model/m.bv
use S = "/model/s"
n *Integer = 3
k = 4
gc = () -> n
gk = () -> k
@hc = () : Integer -> S.f(&gc)
@hk = () : Integer -> S.f(&gk)
```

(`model/s.bv`: `@f = (f () -> (Integer)) -> { return f() }`.) `hc`, `hk`: `ex: error`, js, erlang
and rust. js sends `#_read(…, [["#<:~gc>"], "f"], "./s", [[null]], …)`; `g = () -> 5` passed the
same gets `[["%f",{"re":["Integer"],"writes":false}]]`. The same `gc` passed in the body replies
`3`. A dropped type (every value is typed).

## Want

- `hc` replies `3`, `hk` `4`, on every target, through opre, with a test.

## Done

A function of ours as a value (`&gc`) is lowered to its address in `src/validate.js`
`lowerFnRefReplies`, typed then by `fnValueForm`, which reads the reply the typer finds
(`fn.replyTy`). The lowering runs before the typer, so a function whose reply is a name's value
(`() -> n`, `() -> k`) was typed `() -> (Anything)` there (its return shape untyped), and the arg
went out tagged `null`; a literal's (`() -> 5`) was typed right. In a body the arg took another
path, typed after the typer.

- `lowerFnRefReplies` returns a step that types its addresses (`FnAddress`: `typeEnc` and `ty`)
  and the reply tags it set by name (`wireTag`) again; `validate` runs it right after
  `typeProgram`.
- Test: `opre/callback` (js, erlang, rust through opre), `/model/m`'s `hc` and `hk`, a handler
  passing a function that reads a file-level cell (`n *Integer = 3`) or name (`k = 4`) to
  `/model/s`: `3` and `4`. The js project green (389 suites).

### Probed

| shape | `main` js / erlang / rust | branch |
|---|---|---|
| `@hc = () : Integer -> S.f(&gc)`, `gc = () -> n` (the ticket's) | `ex: error`, all three (opre) | `3`, all three |
| `@hk`, `gk = () -> k` | `ex: error`, all three | `4`, all three |
| `@h`, `g = () -> 5` (existing) | `5` | `5` |
| js arg tag of `&gc` to a service | `[[null]]` | `[[["%f",{"re":["Integer"],"writes":false}]]]` |
| `return &gc` from a handler (js tag) | `%f` `re: ["Integer"]` | the same |
| a term field `R(f: &gc)`, then `r.f()` (js) | typed `Integer` | the same |
| `kk.f(&gc)`, an instance of a class here (js) | `%f` `re: ["Integer"]` | the same |

The last three were right on `main` (another path); compiled only.

On `main` the jest run of the new test fails before any test (`Do not know how to serialize a
BigInt`: a failing `toEqual` on a `5n` reply in a worker); its rows come from asking the host
directly.
