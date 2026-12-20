---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-body-s-writing-local-function-passed-by-reference
---
# A body's writing local function should pass by reference

Follow-up of `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param`, which gives a local
function's tag the claim its name says (`g` reads, `g!` and `g.` write), as a named function's.

```brevity
use S = "/model/s"
c *Integer = 0
@bang! = () : Integer -> {
  g! = () -> {
    c <- 7
    return 7
  }
  return S.w!(&g!)
}
```

Today: refused at compile on every target (src/effects.js, the `FnRef` case): "'&g!' — a '!'
function declared in a body can't be passed by reference yet. Declare it at file level". A
lambda that writes passes (`S.w!(() -> { c <- 1; return 2 })` replies 2 on js, erlang and rust,
tagged `writes: true`).

Want: `&g!` and `&g.` of a body's function pass as a writing lambda does: its tag
`writes: true`, taken by a `=>` param and refused by a `->` one, in-file and to another actor.
Tests: a runtime test on every target, and an opre one to another file actor.

## Also (2026-12-20)

From `a-local-function-written-as-an-expression-that-writes-needn-t-be-named-bang`: a `!` local
written as an expression (`g! = () : Integer -> c <- 3`) is held to its name on that branch, so
`&g!` of one meets the same refusal. Its tag going out (`writes: true`) is that ticket's want,
tested here when `&g!` passes.

## Done

- `&g!` and `&g.` of a body's function pass as a writing lambda does: the refusal in
  `src/effects.js` (the `FnRef` case) goes, and its tag says `writes: true` (by its name, as the
  parent made it). A `->` param refuses one as it refuses any writing function: "'look' takes a
  read-only function here, but '&g!' writes".
- Tests, every target:
  - `__tests__/functions/local_writing_fn_by_reference.test.js`: `&g!` to a `=>` param, its
    reply and its write; `&g.` to `() => ()`; the refusal.
  - `__tests__/functions/lambda_writes_claim.test.js`: `&g!` to another actor, out as
    `#<:localWriting!:g!>` tagged `writes: true` and called back there; `&g.` out as
    `#<:localQuiet!:g.>`, `re: []`, `writes: true`.
  - opre `lambda_to_reading_param`: `&g!` to another file actor's `@w!`, which calls it back,
    its write the caller's.
- `bang.test.js` lost its test of the refusal.
- The "Also" (a `!` local written as an expression, held to its name on the branch of
  `a-local-function-written-as-an-expression-that-writes-needn-t-be-named-bang`) isn't on `main`:
  not tested here.

### Probed

`main` is origin/main 165220cf9: every `&g!` / `&g.` shape below is refused at compile there.

| shape | main | branch js | branch erlang | branch rust |
|---|---|---|---|---|
| `&g!` to the file's `run!`, `g!` capturing a param | refused | `5`, `c` `4` | the same | the same |
| `&g!` in a class's handler, to the file's `run!` | refused | `ex: error` | no reply (60 s) | `6`, `kv` `5` |
| an inline writing lambda in the same place | `ex: error`, every target | the same | the same | the same |
| `&f!` writing a body's own cell (`m *Integer`) | refused | `1` | `ex: error` | codegen refuses `m <- 1` |
| an inline lambda writing that cell | js `2`, erlang fails, rust refused | the same | the same | the same |
| `&g.` to another actor | refused | `#<:quietOut!:g.>`, `writes: true` | the same | in the test, right |

The class and cell rows fail as the inline lambda does on `main`: filed
`a-class-s-writing-lambda-given-to-the-file-s-function-errors` and
`a-body-s-cell-written-by-a-function-it-passes-fails-on-erlang-and-rust` (To Do), each naming
the `&g!` case.

Not probed: `&g!` given to an instance's handler (`kk.take!(&g!)`).
