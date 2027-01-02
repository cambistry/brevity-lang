---
created: 2027-01-01
branch: t/fix-a-launched-call-of-a-destructured-op-that-replies-fails-as-no-type
---
# Fix: a launched call of a destructured op that replies fails as "No type for this Identifier"

Found fixing `fix-a-destructured-op-called-in-a-lambda-errors-on-rust`; `main` has it too.

Problem: with `/s`'s document `{ public: { fi: [{ args: ['Integer'], re: ['Integer'], writes: false }] } }`,

```brevity
use :fi = "/s"
@l! = (n Integer) -> {
  fi(n)...
  return 1
}
```

is refused with `No type for this Identifier (line 3)`. The same launch called dotted (`use S = "/s"`,
`S.fi(n)...`) is refused by the rule it breaks: `'S.fi' returns a value; '...' needs a silent 'fi.'`.

Expect: the destructured form is refused by that rule, naming `fi`: `'fi' returns a value; '...' needs a
silent 'fi.'`.

## Done

The parser reads `fi(n)...` with its dot elided (`fi.`), and for a destructured op that name bound
nothing, so the typer met an unbound callee. A destructured op's launch and effects are now checked as a
dotted call of it is:
- One that replies is refused by the rule, naming `fi`.
- One its document makes silent (`log (Integer) => .`) launches under its plain name, as `S.log(n)...`
  does.
- One called without `...`, silent by its document or by its dot, is refused as silent, as
  `S.log(n)` is. `main` accepted `note.(n)` unlaunched.
- Its documented effect counts (`effect: 'write'`, `purported`, `__untracked` left out), as a dotted
  call's does, not only its name's suffix. `main` accepted `@go = sort(n)` for a writing `sort`.

How:
- `names.js` binds the elided callee to its plain name.
- `settleElidedDots` runs before typing, and renames in place so the binding stays.
- The typer marks a member that never replies a silent call.
- The destructured members and their documents are one map (`destructuredMembers`, src/wire.js),
  read by validate and effects.

Tests:
- `__tests__/front/functions/silent_dot.front.test.js`: the launch's contract, and the three refusals.
- `__tests__/front/functions/bang.front.test.js`: a writer counts, and a reader is no write.
- `__tests__/functions/bang.test.js`: a doc-silent member compiles.
- `__tests__/syntax/use.test.js`: `tell("hi")...` runs, on js, erlang, rust and browser.

Landing: `src/typing.js`'s member-call line (`this.members.has(d)`) is edited by
`fix-a-remote-overload-s-call-is-typed-by-every-profile-s-reply` too. The second to land keeps both:
`silentCall`, and `reachedOf`.

### Probed

Compiled on js, erlang and rust, the same on all three. The launches were run on js, erlang and rust on
the branch.

| Shape | `main` | branch compiles | branch runs: js / erlang / rust |
|---|---|---|---|
| handler, doc-silent `log(n)...` | No type | ok | **hangs** / ok / ok |
| handler, dot-silent `note(n)...` | ok | ok | hangs, as on `main` / ok / ok |
| silent handler `@a. = { log(n)... }` | No type | ok | ok ×3 |
| in a lambda `w. = () -> { log(n)... }` | No type | ok | ok ×3 |
| a class's function | No type | ok | **hangs** / ok / ok |
| in an `if` | No type | ok | **hangs** / ok / ok |
| replying op launched `fi(n)...` | No type | refused by the rule | |
| writer `@a! = sort(n)` | refused (`never writes`) | ok | replies `#<:>`, as `S.sort(n)` does, ×3 |
| writer unmarked `@a = sort(n)` | ok | refused (`writes`) | |
| reader marked `@a! = fi(n)` | refused | refused | |
| `note.(n)` without `...` | ok | refused (silent) | |
| `log(n)` without `...` | refused (`never writes`) | refused (silent) | |

The js hangs are the silent op waited for, as `main`'s `note(n)...` is. That's filed as
`fix-a-destructured-op-s-call-waits-by-where-it-stands-not-by-whether-it-replies`.

Not probed: a launch whose args spread (`log(...t)...`), and a member of a sub-service.
