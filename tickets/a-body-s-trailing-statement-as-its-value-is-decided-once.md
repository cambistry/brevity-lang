---
created: 2026-12-23
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-body-s-trailing-statement-as-its-value-is-decided-once
---
# A body's trailing statement as its value is decided once

Left by `ty-is-the-one-type-field` (2026-12-23; notes/codegen-decides-nothing-2026-12-22.md).
Whether a braced body's last `ExprStatement` is its reply is decided in each codegen:
- JS `src/codegen/javascript/classes.js` (genPublicFn, genFnMethod: "Trailing ExprStatement in
  braced body acts as implicit return");
- Erlang `src/codegen/erlang/program.js` (both function emitters), which `ty-is-the-one-type-field`
  made skip the statements a pass appends after a write (`ADDED_AFTER_WRITE`: `FnReplay`,
  `CellNotify`), so a callback ending in a cell write replies nothing, as on JS and Rust;
- Rust `src/codegen/rust/handlers.js` (`bodyValue`, and the child's at ~314).

Want: the front end lowers it to an `ImplicitReturn`, or marks the body as replying nothing, once.
The codegens read that, and the three copies go.

## From `ty-is-the-one-type-field`'s review (2026-12-23)

A function whose body ends by calling a silent function (`f...`, a `.` signature's call) is itself
silent: typed with no reply (`writes`, no `re`), and a named one is refused unless its name ends
in `.`. An inline lambda (`(s) -> { s.dismiss... }`) has no name and is typed silent. The tail rule
never takes such a call as the body's value. This replaces `ty-is-the-one-type-field`'s `[]` as the
reply of a call through a signature with no reply (src/typing.js, `sig.re ?? intern([])`). The rule
goes in `notes/` before this ticket closes.

## Done

The rule is notes/a-silent-tail-2026-12-28.md.

- **A body's value is decided once** (src/type_infer.js `lowerBodyValues`, run after
  `lowerBranchOrder`). An actor's or class's function, or a lambda, whose last line is a call written
  as a statement gets it as its `ImplicitReturn`. A body ending in a write (`CellNotify`,
  `FnReplay`), a subscription, an `over` or a silent call keeps it as a statement. The copies
  removed:
  - JS `genPublicFn` and `genFnMethod`;
  - Erlang's two emitters, `ADDED_AFTER_WRITE`, and `isSilentGuard`, which never fires (a tail `if`
    can't hold a `return`);
  - Rust `handlerValue` and the local function's two fallbacks;
  - `markFunctionValues`' own fallback: an expression lambda is now wrapped as its `ImplicitReturn`.
- **A silent call is never a value** (`isSilentCall`):
  - a call of a `.` name, or a launch;
  - a call through a signature with no reply, which the typer marks `silentCall` (src/typing.js: a
    param's, a field's, a dependency's `=> .`). This replaces the `[]` such a call gave as a tail.
  - The parser's `ImplicitReturn` of a silent call, a lambda's or a subscription callback's last
    line, is restated as an `ExprStatement`.
- **A function ending on a silent call is silent** (`isSilentFn`). It is typed
  `['%f', { writes: true }]`, with no `re`: in `fnType`, and in `lambdaClaim` for an inline lambda
  or one in a silent slot. A named one, or a lambda bound to a name, is refused without a `.`
  (src/effects.js): `'@f' ends on a silent call, so it replies nothing: name it '@f.'`. A writer
  replies itself after its last line, so it is untouched.
- **Tests:**
  - `__tests__/front/functions/body_value.front.test.js` covers the value, the silent tail, a
    subscription callback, the silent types, and the four refusals beside a writer.
  - `__tests__/functions/lambda_writes_claim.test.js`: a silent lambda's tag is
    `['%f', { writes: true }]` (was `{ re: [], writes: true }`).
- **Corpus** (every test source, three targets, against main cbb4f96b7): the same 6,943 refusals,
  plus the new test's four.
  - JS and Erlang generate the same code, except as below.
  - Rust generates a call-scope line before 38 tail calls, now `ImplicitReturn`s. The 24 files
    holding them pass on Rust.
  - A type's member function no longer emits its tail construction as a dead statement (it replies
    `BvObject::empty()` on main and on the branch alike).
  - A subscription callback ending on a silent outer call sends it and replies nothing, where Erlang
    made it the callback's value; JS awaits the send.
  - A silent lambda's tag drops `re: []`.
- **An entry write is a write.** The first readying's suite found one regression, on Rust:
  `over(ks) (n Text) -> { ds[n] <- Doc(…) }` sent its write `fr: ':bang!'` where main sends
  `':bang!:@0'` (`__tests__/services/dir.fs.test.js`). The pass had taken the write's lowered call as
  the lambda's value. Each write src/type_namespaces.js lowers to a call is now marked `write` on its
  statement (an actor's `self[k] <-`, a made one's `c[k] <-`, a held one's, a Dir's `ds[k] <-`, and
  the conflict check ending a Dir view's write-back), and the pass leaves it a statement. On main and
  on the branch now, `c[k] <- v` and `self[k] <- v` as a lambda's last line stay statements, which the
  branch had made values. The new case is `__tests__/front/services/dir.fs.front.test.js`. js,
  erlang and rust all pass whole (23,562 tests).
- Filed: `js-a-lambda-s-launch-of-an-own-silent-function-never-runs` (Exterminate). The same on
  main.
- `__tests__/syntax/mutation.test.js` names an equivalence it lacked: an untyped head in a clause
  list takes the type the other heads share (src/clause_lists.js). The new test's sources shift the
  seeded sample onto one (`(a Integer, b Integer)` to `(a , b Integer)` beside a `0` head), the same
  tree on main and on the branch.

### Probed

Run on main (cbb4f96b7) and the branch, by actor and messages (each shape's reply):

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| handler tail `one(y)` after a bind | `re: 5` | `re: 5` | `re: 5` | `re: 5` | `re: 5` | `re: 5` |
| class function's tail call, through an instance | `re: 9` | `re: 9` | `re: 9` | `re: 9` | `re: 9` | `re: 9` |
| lambda's tail call, `return h(x)` | `re: 5` | `re: 5` | `re: 5` | `re: 5` | `re: 5` | `re: 5` |
| `@bump.` ending on `g...`, then `@quiet.` (`q. = () -> { g... }`, `q...`), then read | `re: 1`† | `re: 2` | `re: 2` | `re: 1`† | `re: 2` | `re: 2` |
| `run. = (k () => .) -> { h. = () -> { k() }; h... }` | runs | runs, `go.` posts `error` | runs | runs | runs, no error | runs |
| `@f = { g... }` | refused (writes) | refused | refused | refused: name it `@f.` | same | same |
| `@one = (s: Sink) -> { s.push... }`, `s.push.()` | compiles | compiles | compiles | refused: name it `@one.` | same | same |
| `run = (k: () => .) -> { k() }` | refused (writes) | same | same | refused: name it `run.` | same | same |
| `@f! = { g... }` (a writer) | compiles | compiles | compiles | compiles | compiles | compiles |
| `h. = () -> { g... }`'s type | `{ re: [] }` | | | `{ writes: true }` | | |

† JS doesn't run the lambda's `g...`: the filed bug.

Not probed: a dependency's documented silent function as a body's tail (`Log.write(m)...`, typed by
the document's `noReply`).

## Sent back from review (2026-12-28)

A small regression, and an error message that can't be followed. The rest is right: ordinary tail
calls reply as on `main` on every target, and so do a dependency's silent calls
(`@go. = { Log.log("x")... }`, and in a writer and a class's function), which `### Probed` had left
out.

**1. Regression: an `over` whose lambda ends on a silent call, used as a value.**

```brevity
Box = () -> *{
  c *Integer = 0
  @q. = { c <- c + 1 }
}
@bound = { b = Box(); xs = over([1, 2]) (a) -> { b.q... }
  return 1 }
@tail = { b = Box(); over([1, 2]) (a) -> { b.q... } }
```

| Shape | Target | `main` | Branch |
|---|---|---|---|
| `@bound` | rust | `re: 1` | compile error: `rust: a map's function has no value to map to` |
| `@bound` | js, erlang | `re: 1` | `re: 1` |
| `@tail` | rust | `re: [null, null]` | the same compile error |
| `@tail` | js, erlang | `re: [null, null]` | `re: ['#<:>', '#<:>']`, the actor's own address |

The same from a class's function. `main`'s nulls are wrong too. Likely cause: the lambda, with no
value, falls off its end, where a lambda replies self. An `over` as a plain statement works.

**2. The refusal of a guard with a value before a silent tail names a fix that is refused too.**

```brevity
@go = (c Boolean) -> { b = Box(); if (c) { return 1 }; b.q... }
```

`main` compiles it: `go(true)` replies `1`, `go(false)` an empty or null reply. The branch says
`'@go' ends on a silent call, so it replies nothing: name it '@go.'`; it does reply on one path,
and `@go.` is refused: `'@go.' is silent — 'return' takes no value`.

**Gaps, the same on `main`:**

| Shape | js | erlang | rust |
|---|---|---|---|
| `@go = { b = Box(); b.b!()... }`, a writer launched last | error reply | `re: null` | the Box's address |
| `@go = (c Boolean) -> { b = Box(); if (c) { b.q... } }`, no `.` asked for | null or empty reply | the same | the same |
| `@go. = (c Boolean) -> { if (c) { return }; n <- n + 1 }`, `go.(true)` | right | the write runs, and `re: []` is sent | the write runs |
| `over([1, 2]) (a) -> { g... }`, `g.` the actor's own | `g` never runs | right | compile error: `a 'LaunchStatement' statement in a loop's body has no code` |

Before readying again:
1. Refuse a silent lambda in an `over` that gives a value, once, in the front end; a `front` test of
   it, and its rows in `### Probed`.
2. A message of its own for a body that replies on one path and ends on a silent call on another.
3. Settle in notes/a-silent-tail-2026-12-28.md what a launched writer written last gives, and a
   silent call ending a lone `if`; then fix or file each.
4. File the silent function's early exit (erlang, rust) and rust's launch in an `over`'s lambda
   (Exterminate). js's half of the last looks like
   `js-a-lambda-s-launch-of-an-own-silent-function-never-runs`: check, and add it there.

Not checked in this review: overloaded functions, `sub` callbacks at run time.

## Decided (the user, 2026-12-28)

Item 3 of the send-back: a body ending on a launch (`b.b!()...`, a writer launched last) and a
lone `if` whose branch ends on a silent call both reply nothing, so each is a silent tail, refused
as one (`name it '@go.'`). Written into notes/a-silent-tail-2026-12-28.md with the work.

Item 2 (the user, 2026-12-28):
- **A body ending on a non-value statement** (a write, an `over`, a subscription, a lone `if` that
  doesn't run) **replies `()`, the empty tuple.** The note's "replies nothing" for those is `()`;
  only a silent call (`...`, `g.()`) replies nothing at all.
- **A body whose paths mix `()` or a value with a silent end is illegal:** it has no name to take,
  neither `@go` nor `@go.`. Its own message, not "name it '@go.'". E.g.
  `@go = (c Boolean) -> { b = Box(); if (c) { return 1 }; b.q... }`.
- So the lone `if` of item 3 (`if (c) { b.q... }`) mixes a silent path with `()` under `@go`; named
  `@go.`, every path is silent, and it compiles. The refusal "name it '@go.'" stands for it.
- **A lone `if` written last is no value.** `@go = { if (false) {} }` replies `()`, with the
  empty block's warning; today it's refused (`An empty block '{}' gives no value, and this 'if' is
  used as one`), which then holds only where a value is wanted (`x = if (c) {}`).
  `@go = (c Boolean) -> { if (c) { x = 1 } }` replies `()` on both paths. So does a lone `if` whose
  branch has a value (the user, 2026-12-28): `() -> { if (false) 123 }` replies `()`, its branch's
  value no reply of the body's. Only an `if` with an `else` written last is the body's value.
  - *Default taken (2026-12-28), asked and unanswered:* the unused-value check
    (`'123' is a value, and nothing uses it`) leaves a lone `if` written last alone, as the user's
    example asks; a lone `if` with a value elsewhere (`if (c) 123; return 1`) stays refused. To
    overturn: refuse both, or exempt both.
- **Empty braces are an empty body** (the user, 2026-12-28, confirming the default
  `braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused` left open, the other
  way): an empty Map needs a type, and a body gives it none, so `() -> {}` and `@go = {}`
  (comments inside included, `() -> { \\ empty \\ }`) are an empty body, replying `()`. `() -> ()`
  stays the best spelling of it (the note's examples and the docs write it); `() -> {}` is allowed
  and means the same. Named
  `.` (`fire. = {}`), it is silent. notes/map-and-collection-literals-2026-12-26.md's "Braces" and
  its refusal (`Empty braces are no function's body and no value…`) change with it; `x = {}`
  stays refused, an untyped empty Map. Read so: where a declared reply types it
  (`@m = () : Map[Text, Integer] -> {}`), `{}` is that Map.
