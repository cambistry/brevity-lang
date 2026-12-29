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

### Done after the send-back (2026-12-28)

The decisions below (`## Decided`) are in notes/a-silent-tail-2026-12-28.md, 1 and 4 to 8, and
notes/map-and-collection-literals-2026-12-26.md's "Braces".

- **Send-back 1, an `over` of a silent function used as a value:** refused once
  (src/validate.js `refuseSilentMaps`, after `lowerBodyValues`). An `over` that is no statement of
  its own (bound, written last, returned, an arg) with a silent function is refused: `'over' maps
  each element to its function's value, and this function is silent: it gives none. Use the 'over'
  as a statement, or give its function a value`. As a statement it compiles, in a replying or a
  silent body. Rust's `a map's function has no value to map to` isn't reached.
- **Send-back 2, a reply on one path and a silent end on another:** `silentTail`
  (src/type_infer.js), used by both checks in src/effects.js. A body ending on a silent call that
  has a `return` of its own (a value, or bare: `()`) is refused: `'@go' replies on one path and ends
  on a silent call on another, so no name fits it: '@go' replies, and '@go.' never does. Reply on
  every path, or on none`. Under `@go.` a bare `return` compiles, and `return 1` keeps its refusal
  (`'return' takes no value`).
- **Send-back 3:**
  - A launch written last (`b.b!()...`, `ellipsis` on its statement) is a silent call
    (`isSilentCall`), in `bodyTail` and `restate` too.
  - A lone `if` a branch of which ends silent makes the body end silent (`endsSilent`): under
    `@go`, "name it '@go.'"; under `@go.` it compiles.
- **A lone `if` written last is no value** (`loneIf`, src/type_infer.js). `restate` makes the
  parser's `ImplicitReturn` of one a statement, and src/empty_blocks.js reads it as one through the
  same `loneIf`, so `@go = { if (false) {} }` compiles with its warning. `() -> { if (false) 123 }`
  replies `()`, and `if (c) 123; return 1` stays refused.
- **A declaration ending on a statement with no value replies `()` in the tree.**
  `lowerBodyValues` writes in its empty reply (`Reply` of no fields, `tailValue`) for an actor's
  or class's function that isn't silent or a writer. Without it, each target chose: Rust's child
  dispatch replied `re: null` where its file dispatch replied `re: []`. It runs after the restating
  walk, so a lone `if` reads as the statement it is.
- **Empty braces where a body stands are an empty body** (src/parser.js `mapLiteralAhead(at, body)`,
  `emptyBody` on the brace). A declaration's, a lambda's, a member's or an event handler's
  `{}` is `-> ()`'s body (a `Reply` of no fields, or `returnType: '()'` for a lambda), or a silent
  name's empty body. Braces holding only blank lines and comments count too. A declared reply
  (`() : Map[K, V] -> {}`) or a following `as` keeps them the empty Map. As a value (`x = {}`) they
  stay the empty Map, refused untyped. The parse-level guard for braces no path took says `Empty
  braces here are no body, no block and no value`.
- **JS: an empty reply's forward carried `ty: null`**, filed as
  `js-a-forwarded-empty-reply-from-an-instance-carries-ty-null` and fixed here: the tag was the
  front end's already (`forwardFields`, empty), and the codegen wrote `genTyBody`'s null out as a
  literal.
- **Tests:**
  - `__tests__/front/functions/body_value.front.test.js`: a launch last, a lone `if`'s silent
    branch, the mixed paths (a value, a bare `return`, a named lambda, and both under a `.` name),
    the lone `if`'s `()` with its contracts, and an `over` of a silent function in each place.
  - `__tests__/front/functions/empty_bodies.front.test.js`: empty braces as a body, replying or
    silent, commented, Map-typed by a reply or `as`; `x = {}` refused.
  - `__tests__/front/html/element.front.test.js`: a handler of empty braces is an empty body.
  - `__tests__/functions/void_return.test.js`, on every target: empty braces, a lone `if` on both
    paths and with a value, and a class's lone-`if` function forwarded.
- **Filed** (Exterminate), each the same on main:
  `a-silent-function-s-early-return-runs-what-follows-on-erlang-and-rust` and
  `rust-a-launch-in-an-over-s-lambda-has-no-code`. JS's half of the last is added to
  `js-a-lambda-s-launch-of-an-own-silent-function-never-runs`.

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

| `@braces = () -> {}`, `@bare = {}`, `() -> { \\ empty \\ }` | refused (untyped Map) | same | same | `re: []` | `re: []` | `re: []` |
| `fire. = {}`; a lambda `f = () -> {}` | refused (untyped Map) | same | same | compiles | same | same |
| `@typedMap = () : Map[Text, Integer] -> {}` | `re: []`, `ty: ['%t','Map']` | same | same | same | same | same |
| `x = {}` | refused (untyped Map) | same | same | same | same | same |
| `@loneEmpty = { if (false) {} }` | refused (empty block as a value) | same | same | `re: []` | `re: []` | `re: []` |
| `@loneBind = (k) -> { if (k) { x = 1 } }`, true / false | `re: 1` / `re: null` | same | doesn't build | `re: []` / `re: []` | same | same |
| `@loneValue = () -> { if (false) 123 }` | `re: null`, `ty: 'null'` | same | same | `re: []` | `re: []` | `re: []` |
| `x = if (k) {}` | refused | same | same | refused | same | same |
| class `@lone` (as `@loneBind`) forwarded, `return b.lone(true)` | `re: 1`, `ty: null` | `re: 1` | doesn't build | `re: []` | `re: []` | `re: []` |
| class `@e = () -> ()` forwarded | `re: []`, `ty: null` | `re: []` | `re: []` | `re: []` | `re: []` | `re: []` |
| `@launchLast = { b.b!()... }` | compiles (error / `null` / an address, per the review) | | | refused: name it `@launchLast.` | same | same |
| `@launchLast. = { b.b!()... }` | no reply | same | same | no reply | same | same |
| `@loneSilent = (k) -> { if (k) { g... } }` | refused (writes) | same | same | refused: name it `@loneSilent.` | same | same |
| `@loneSilent.`, then read | | | | runs `g` | same | same |
| `@mixed = (k) -> { if (k) { return 1 }; b.q... }` | compiles | same | same | refused: one path replies | same | same |
| `@mixedBare = (k) -> { if (k) { return }; g... }` | refused (writes) | same | same | refused: one path replies | same | same |
| `xs = over([1, 2]) (a) -> { b.q... }`; one written last | `re: 1`; `re: [null, null]` (rust: build error on the branch before this pass) | | | refused: a silent `over` | same | same |
| the same `over` as a statement, then `return 1` | `re: 1` | `re: 1` | `re: 1` | `re: 1` | `re: 1` | `re: 1` |
| `@early. = (c) -> { if (c) { return }; n <- n + 1 }`, `true`, then read | no reply, `0` | `re: []`, `1` | no reply, `1` | the same as main | | |
| `over([1, 2]) (a) -> { g... }` in `@overLaunch!`, then read | `0` | `2` | build error | the same as main | | |

† JS doesn't run the lambda's `g...`: the filed bug. The last two rows are the bugs filed above.

Not probed: a dependency's documented silent function as a body's tail (`Log.write(m)...`, typed by
the document's `noReply`), which the review checked; overloaded functions and `sub` callbacks at run
time; an empty-braces event handler at run time (the dom project runs in the suite).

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

## Sent back from review (2026-12-28, second)

The first send-back's points are fixed: trailing calls, silent tails, writers and a dependency's
silent calls are right on every target. Making a lone `if` written last no value breaks bodies whose
lone `if` holds a `return`, and doesn't reach lambdas.

**1. Regression: a lone `if` written last that holds a `return`.**

```brevity
n *Integer = 0
@one = (c Boolean) -> { if (c) { return 1 } }
@two = (c Boolean) -> { if (c) { return 1 }; if (n == 0) { return 2 } }
```

| Shape | Target | `main` | Branch |
|---|---|---|---|
| `one(true)` | js | `re: 1` | no reply at all |
| `one(true)` | rust | `re: 1` | compile error: `An if block can't hold a Return statement` |
| `one` | erlang | the same compile error | the same |
| `two(false)` | js | `re: 2` | `re: 2` |
| `two(false)` | rust | `re: 2` | `re: []`, wrong and silent |
| `two` | erlang | compile error | the same |

The same for a private function and a class's (js, rust), and in a handler for `return x, k: 1`, a
bare `return` and `if (c) return 1`; on js also nested in another lone `if`, a `-->` body, and with
a declared reply. In a lambda, erlang goes from `re: 1` to that compile error, as rust does.

**2. Regression, js: a guard, then a lone `if`.**
`{ if (c) { return 1 }; if (n == 0) { 5 } }`, `c` false (or `{ x = 5 }` for `{ 5 }`):

| | js | erlang | rust |
|---|---|---|---|
| `main` | `re: 5` | `re: 5` | not run |
| Branch | `ex: { go: 'error' }` | `re: 5` | `re: []`, right by the rule |

**3. A lambda ending on a lone `if` doesn't reply `()`,** as decided. `lowerBodyValues` writes the
empty reply for an actor's functions only (`declared`).

```brevity
@go = (c Boolean) -> { f = (k Boolean) -> { if (k) { 5 } }; return f(c) }
```

| | js | erlang | rust |
|---|---|---|---|
| `main`, `true` | `5` | `5` | `5` |
| Branch, both | `'#<:>'`, the actor's address | `'\\#<:>'`, Text | `null` |

`xs = over([1, 2]) (a) -> { if (a == 1) { 5 } }`: js and erlang give `['#<:>', '#<:>']`, rust a
compile error (`rust: a map's function has no value to map to`); `main` `[5, null]` on js and rust.

**4. Regression: a lambda's declared Map.** `f = () : Map[Text, Integer] -> {}` in a handler, then
`return f()`: an empty Map on `main`, refused on the branch (`Cannot use result of 'f' as a return
value — '()' is not a value`), on every target. Given inline as an arg, it compiles and errors at
run time on js and erlang. An actor's, a private and a class's function are right.

**5. Forms that compile and then fail:**

| Shape | js | erlang | rust |
|---|---|---|---|
| `over([1, 2]) (a Integer) -> {}` as a statement | error reply (`the destructure got 0 values for 1`) | error reply | right |
| the same, bound | error reply | error reply | compile error |
| `f(() -> {})`, `f = (k () -> (Integer)) -> { return k() }` | error reply | error reply | error reply |

`-> ()` for `-> {}` fails so on js and erlang too, the `over` on `main` as well.

**6. An `if`/`else` with one silent branch, used as a value.** `b.q.` silent, `b = Box()`:
- `xs = over([1, 2]) (a) -> { if (a == 1) { b.q... } else { 1 } }; return xs`: `[null, 1]` on js and
  erlang on `main`; on the branch erlang replies an error, js the same with its tags lost.
- `return if (c) { b.q... } else { 1 }`: compiled on `main`; now `No type for this IfExpr`.

Before readying again:
1. A `return` in a lone `if` written last replies on that path, on every target, erlang included;
   falling through replies `()` (decided below). Settle
   `a-tail-if-that-may-fall-through-replies-alike-on-every-target` (Exterminate) with it.
2. The empty reply is written into every body that ends on a statement with no value: a lambda's
   too, after a guard too.
3. A lambda's declared reply types its `{}`, as a function's does.
4. An `over` as a statement takes a function replying `()`; as a value it's refused, as a silent
   one's is. A function replying `()` given where a reply is wanted is refused.
5. An `if`/`else` with a silent branch, used as a value, is refused with its own message.
6. Runtime tests on every target of 1 to 3, and their rows in `### Probed`.

Not checked in this review: overloaded functions, `sub` callbacks at run time.

## Decided (the user, 2026-12-28, second)

- **Falling through a lone `if` written last replies `()`,** one that `return`s included:
  `(c Boolean) -> { if (c) { return 1 } }` replies `1`, or `()`. This replaces the `null` recorded in
  `a-tail-if-that-may-fall-through-replies-alike-on-every-target` (2026-12-23).
- **A declared reply its body doesn't give is refused:** `() : Integer | null -> { if (c) { 5 } }`
  ends on a lone `if`, which gives no value. The message says to add an `else`, or a `return`.

Both go in notes/a-silent-tail-2026-12-28.md, 8.

## Answered (2026-12-28, second send-back)

1. **A `return` in a lone `if` written last replies on that path; falling through, `()`.** The
   lone `if` stays the guard it reads as (an `ImplicitReturn` of its `if`, as `if (c) { return 1 }`
   before more lines is), and the body's empty reply is written in after it (src/type_infer.js
   `lowerBodyValues`, `fallsThroughLoneIf`); the typer types that fall-through `()`, so `@one` is
   `(Boolean) -> (Integer) | ()`. Every target's guard code takes it as written, erlang included:
   `one`, `two`, `return x, k: 1`, a bare `return`, `if (c) return 1`, nested in another lone `if`,
   a `-->` body, a private function's, a class's. On the way, erlang's guard dropped a `return`'s
   named values beside positional ones (`return 1, k: 2` replied `1`, on `main` too, whatever the
   tail): fixed (src/codegen/erlang/program.js `makeErlDispatchRet`).
   `a-tail-if-that-may-fall-through-replies-alike-on-every-target` is settled by it: `()` on
   every target, as decided.
2. **The empty reply is written into every body ending on a lone `if`,** a lambda's too (an empty
   `return`), after a guard too.
3. **A lambda's declared reply types its `{}`** (src/parser.js): `() : Map[Text, Integer] -> {}`
   is its empty Map. Called where it's written, the lambda is lifted to a named clause, which
   dropped its declared reply (`namedClause`): kept now, so `(() : List[Integer] -> [])()`, refused
   on `main`, is right too.
4. **An `over` as a statement takes a function replying `()`:** the front end marks it `unused`
   (src/validate.js, contracted as `OverExpr.unused`), and js and erlang discard each reply
   instead of taking one value of it; rust, inlining the lambda as a loop body, takes its empty
   `return` as the element done. **As a value, a function that may reply `()` is refused,** as a
   silent one is. **A lambda given as an arg is judged by its type against its slot's**
   (src/validate.js `lambdaTy`), so `f(() -> {})` for `() -> (Integer)` is refused, as
   `f(&h)` was; `f(() -> "a")`, which compiled on `main`, too. A writer's slot (`=>`) keeps its
   own check.
5. **An `if` used as a value with a silent branch is refused** with its own message (src/typing.js
   `refuseSilentBranch`); as a statement it stands.
6. **The decided refusal:** a declared reply `()` isn't one of, on a body ending on a lone `if`,
   is refused, with the message to add an `else` or a `return`.

Tests: `__tests__/functions/void_return.test.js` (every target: 1 to 4), front cases in
`__tests__/front/functions/body_value.front.test.js` and `keywords/over.front.test.js`.
notes/a-silent-tail-2026-12-28.md, 8 to 10.

### Probed (second send-back)

By actor and messages, on `main` (43960ccf4) and the branch:

| Shape | main js | main erlang | main rust | branch, every target |
|---|---|---|---|---|
| `{ if (c) { return 1 } }`, `true` / `false` | `1` / `null` | compile error | `1` / `[]` | `1` / `[]` |
| the same, `if (c) return 1`; nested; a `-->` body | `1` / `null` | compile error | `1` / `[]` | `1` / `[]` |
| `two(false)` (two lone `if`s, each returning) | `2` | compile error | `2` | `2` |
| `return 1, k: 2` in it | right | compile error | right | right |
| `return 1, k: 2` in a guard, another tail after | right | `1`, `k` dropped | right | right |
| a guard, then `if (n == 0) { 5 }`, `false` | `5` | `5` | not run | `[]` |
| a class's `if (c) { return 1 }`, forwarded, `false` | `null`, `ty` Integer | error | `null` | `[]` |
| lambda `(k) -> { if (k) { 5 } }`, `true` | `5` | `5` | `5` | `[]` |
| lambda `(k) -> { if (k) { return 5 } }`, `true` / `false` | not probed | `1`, per the review | not probed | `5` / `[]` |
| `xs = over(…) (a) -> { if (a == 1) { 5 } }` | `[5, null]` | error | `[5, null]` | refused |
| `f = () : Map[Text, Integer] -> {}`; inline | refused | refused | refused | `{}` |
| `over(…) (a) -> {}` / `-> ()` as a statement | error | error | right | right |
| `f(() -> {})`, `f(() -> "a")` for `() -> (Integer)` | error reply; compiles | same | same | refused |
| `return if (c) { b.q... } else { 1 }` | `[]` | `[]` | not run | refused |
| `over` mapping `if … { b.q... } else { 1 }` | `[null, 1]` | `[null, 1]` | not run | refused (may reply `()`) |
| the same `if` as a statement | compiles | compiles | compiles | compiles |
| `: Integer \| null -> { if (c) { 5 } }` | compiles | compiles | compiles | refused (decided) |

Not probed: overloaded functions, `sub` callbacks at run time, a lambda bound to a silent name.

## Sent back from review (2026-12-28, third)

The second send-back's six steps and both decisions are done, and right on every target probed. One
regression, of the rule that an `over` whose value is used refuses a function that may reply `()`.

**1. Regression: an `over` that ends a block is taken as a value.** Each is refused on the branch with
"'over' maps each element to its function's value, and this function may reply '()'":

```brevity
n *Integer = 0
@cell! = {
  over([1, 2]) (a Integer) -> { over([10, 20]) (b Integer) -> { n <- n + b } }
  return n
}
@branch = (c Boolean) -> {
  m *Integer = 0
  if (c) { over([1, 2]) (a Integer) -> { if (a == 2) { m <- m + a } } }
  return m
}
```

| Shape | js `main` | erlang `main` | rust `main` |
|---|---|---|---|
| nested, the inner writes a file cell (`@cell!`) | `60` | `60` | refused: "a map's function has no value to map to" |
| nested, the inner writes a local cell | refused: "a body ending on 'm' … with no tail" | `60` | refused, the same |
| nested, the inner `{ if (a == 1) { m <- m + b } }` | `0` (wrong) | `30` | refused: "a value reached rust codegen with no type" |
| last in an `if`'s branch (`@branch`), with an `else { m <- 9 }` too | right | right | refused, the same |
| `over(…) (a) -> { if (a == 1) { over(…) (b) -> { if (b == 10) { m <- m + b } } } }` | `10` | `10` | refused, the same |
| a writer's last line nested so, `@go! = { over(…) (a) -> { over(…) (b) -> { if (a == 1) { n <- n + b } } } }` | `n` stays `0` (wrong) | `30` | refused, the same |

Cause: `refuseSilentMaps` (src/validate.js) takes an `over` as unused only as an `ExprStatement`'s
own `expr`. One that ends the lambda of an unused `over`, or a branch of a statement `if`, is as unused.

**2. `else if` with no final `else`** isn't reached by the lone `if`'s rule (`loneIf` asks for no
`else` at all). The same on `main`, falling through:

| Shape | js | erlang | rust |
|---|---|---|---|
| `{ if (c) { return 1 } else if (n == 1) { return 2 } }` | `null` | "An if block can't hold a Return statement" | `[]` |
| `{ if (c) { 1 } else if (n == 1) { 2 } }` | `null` | `null` | `null` |
| the second, declared `: Integer` | `null`, not refused | the same | the same |
| the first, a lambda's | `null`, tagged Integer | not a value, tagged Integer | `ex` |

**3. Gaps, the same on `main`:**

| Shape | Wrong on |
|---|---|
| `{ if (c) { return 1 } else { x = 2 } }`, `false` | js: `2`; rust: `[]`; erlang: "An if block can't hold a Return statement" |
| `over([1, 2]) (a Integer) -> { if (a == 1) { return }; x = a }` as a statement (fixed here on js and erlang) | rust: the same compile error |
| `@go. = (c Boolean) -> { if (c) { return } }` | erlang, rust: the same compile error |
| `return [f(c)]`, `f = (c Boolean) -> { if (c) { return 5 } }`: compiles, where `x = f(c)` is refused | every target, `false`: `ex` |

Before readying again:
1. An `over` is unused where it ends the lambda of an unused `over`, or a branch of an `if` that is
   itself a statement or ends such a body, at any depth. Runtime tests on every target of the shapes
   in 1, rust included.
2. An `if … else if …` with no final `else` written last is a lone `if`: `()` falling through, its
   `return`s replied, and a declared reply `()` isn't one of refused. Tested as the lone `if` is.
   notes/a-silent-tail-2026-12-28.md, 8, says so.
3. The four gaps in 3: checked for tickets, and filed (Exterminate) where there's none.

Hold the ticket to that: anything else found is filed, not fixed here.

Not checked in this review: overloaded functions, `sub` callbacks at run time, the test suite.

## Answered (2026-12-28, third send-back)

1. **An `over` ending an unused body is unused** (src/validate.js `refuseSilentMaps`): an unused
   `over`'s function's last line, and each branch of an unused `if` (its `else if`s among them),
   are unused in turn, at any depth. Rust takes an unused `over` as a loop wherever it stands, by
   `unused` (`genRustOverLoop`, from the statement path and the expression path alike), not by
   standing as an `ExprStatement`. js gave a closure in an unused `over` a value body: it is
   generated silent (`unusedClosure`). And js wrapped each List function's function as
   `async (...a)`, which shadowed a Brevity param `a` the inner closure captured: the wrapper's is
   `_bvA`. That was `nestedIf`'s `0` and the writer's lost writes, and a used nested `over`'s
   wrong values on `main` (`[[20, 40], [20, 40]]` for `[[11, 21], [12, 22]]`).
   A subscription's callback and a silent function (an event handler) reply nothing, so what ends
   them is unused too (an `over` ending a callback: `instance_subscriptions`' peers, red on rust
   until it was). Rust's statement path still takes any `over` standing as a statement as the
   loop, as on `main`, for the bodies codegen runs for their effects without the front end saying
   so (a handler's, a local function inlined as a call statement).
2. **An `else if` chain with no final `else` is a lone `if`** (src/type_infer.js `loneIf`;
   `endsSilent` reads each branch of the chain): its returns replied, `()` falling through, a
   declared reply `()` isn't one of refused ("with no final 'else'").
   notes/a-silent-tail-2026-12-28.md, 8 and 9, say both.
3. **The four gaps filed** in Exterminate, none having a ticket:
   `an-if-whose-else-falls-through-after-a-returning-branch-replies-alike`,
   `rust-an-unused-over-s-function-with-a-guard-return-compiles`,
   `a-silent-function-s-lone-if-with-a-bare-return-compiles`,
   `a-call-that-may-reply-empty-is-refused-as-a-list-s-element`. Each still shows on the branch as
   the review found it.

Tests: `void_return.test.js` steps 35–46 (the send-back's shapes in 1, and the chain in 2), 100
passing on js, erlang, rust and browser; front: `over.front.test.js` ("an over ending a body whose
value is unused") and `body_value.front.test.js` ("an else-if chain with no final else").

### Probed (third send-back)

Run, `main` (fc8cef262) beside the branch. "right": `@cell!` 60, local 60, nested `if` 30,
`@branch` 2 / 9, deep 10, `@go!` then `k` 30.

| Shape | js `main` | erlang `main` | rust `main` | branch, every target |
|---|---|---|---|---|
| the send-back's six nested `over` shapes | `local`: refused; `nestedIf` `0`; `@go!` `k` `0` | right | refused | right |
| a class's writer, nested `over` with `if (a == 1)` | `0` | refused (if block) | refused (no type) | `30` |
| a bound writer lambda's `over`, called from an `over` | `30` | refused | refused | `30` |
| a used nested `over` (`a + b`) | `[[20, 40], [20, 40]]` | refused | refused | `[[11, 21], [12, 22]]` |
| `else if` chain falling through: return, value, a lambda's (the review's) | `null` | refused / `null` | `[]` | `2`; `()`; `1` / `()` |
| a class's chain, `pick(false)` | `2` | refused (the file: its `@run!`) | refused (the file) | `2` |
| the chain declared `: Integer` | `null`, not refused | the same | the same | refused |

Not probed: the deferred path, overloaded functions, `sub` callbacks.
