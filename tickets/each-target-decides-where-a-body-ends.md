---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/commit/278a7effad13ea6341f862a45ed6462eb9cfdc79
---
# Fix: each target decides where a body ends, and which of its lines run

Problem:

```brevity
n *Integer = 0
texts *Map[Text, Text] = Map()
g. = { n <- n + 1 }
note. = (k Integer) -> { n <- n + k }

@falls = (c Boolean) -> { if (c) { return 1 } else { x = 2 } }
@line! = (c Boolean) -> {
  if (c) {
    texts.put!("a", "b")
    n <- 1
  }
  return texts
}
@early. = (c Boolean) -> {
  if (c) { return }
  n <- n + 1
}
@lone. = (c Boolean) -> { if (c) { return } }
@launch. = {
  q. = () -> { g... }
  q.()
}
@over! = {
  over([1, 2]) (k Integer) -> { note(k + 100)... }
  return 0
}
```

Each row on a new actor:

| | js | erlang | rust | expect |
|---|---|---|---|---|
| `falls(false)` | `2` | refused, "An if block can't hold a Return statement" | `[]` | `[]` |
| `line!(true)` | `{}` | `{}` | `{}` | `{ a: 'b' }` |
| `early.(true)`, then `n` | `0` | replies `[]`, then `1` | `1` | no reply, `0` |
| `lone.(true)` | right | refused, the same | refused, the same | no reply |
| `launch.`, then `n` | `0` | `1` | `1` | `1` |
| `over!`, then `n` | `0` | `203` | refused (`rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies`) | `203` |

From `erlang-a-silent-function-firing-itself-past-a-guard-hangs`:

Problem: on erlang, a silent function that returns early on a guard and then fires itself never lets the
handler waiting on it reply: the router times out ("no reply of actor … within 60 s"). js replies 6.
The same function with no guard (`if (k > 0) { … add(k - 1)... }`) replies 6 on erlang, and so does a
guarded silent function that doesn't fire itself (`bump.` in `__tests__/functions/silent_dot.test.js`).
Seen on `main` (fa0ef06b6) and on `t/every-name-and-call-has-its-type`, which made the unguarded
form compile (`a-call-s-reply-doesn-t-give-its-type-everywhere-it-s-read`).

```brevity
x *Integer = 0
add. = (k Integer) -> {
  if (k <= 0) { return }
  x <- x + k
  add(k - 1)...
}
@v! = () -->
  add(3)...
  repeat while (x < 6) __tick__()
  return x
end @v!
```

## Expect

Where a body ends, and which lines are statements, is the front end's to say, once
(notes/a-silent-tail-2026-12-28.md; notes/codegen-decides-nothing-2026-12-22.md).

1. **An `else` that falls through ends the body on its last line:** it replies that line's value, a bind's
   its bound value (an assignment is a value: notes/what-a-bind-evaluates-to-2026-12-06.md; the user,
   2026-12-29), so `falls(false)` replies `2`; one ending on a statement with no value (a lone `if`, a
   silent call) replies `()`, as past a lone `if`.
2. **A line that isn't its body's last is a statement, in a branch as in a function.** The parser holds
   every bare line as an `ImplicitReturn`; `asStatement` (src/bare_calls.js) demotes only a branch's last
   line, and js's `genIfBlockStatements` gives each to the branch's value. A Map cell's `put!` is lost; a
   service's writer that replies nothing throws ("the destructure got 0 values for 1": from the ticket,
   not rerun). In a nested branch and a loop's too.
3. **A bare `return` in a silent function ends the call:** nothing after it runs, and nothing is replied,
   a lone `if` holding it included. A replying function's guard is lowered in src/branch_order.js (its
   rest is its `else`, ae2b71d6e): the silent one's the same way, not per target.
4. **A lambda's launch or fire of an own silent function runs on js,** in a local lambda and in an
   `over`'s. `{ note(k + 100)... }` parses as an `ImplicitReturn` of the call (`elidedDot`), and
   src/codegen/javascript/classes.js writes a body with nothing in it.

- **From `erlang-a-silent-function-firing-itself-past-a-guard-hangs`:** `v!` replies `re: 6, ty: 'Integer'` on every target. Rust not probed.
  
  Tests: a runtime test beside "a silent function fires itself" in `__tests__/functions/silent_dot.test.js`.

Tests: a runtime test of each row on every target, a `front` test of 1 to 3's lowered form. Two more, right on
every target since ae2b71d6e and in no suite test: `a-file-level-function-destructuring-its-own-recursive-call-never-replies`'s
`fileSpan`, and `erlang-a-local-lambda-calling-itself-hangs`'s `recur`, in `functions/recursion.test.js`. After it,
`site/board/board.bv`'s workarounds (`take!`, `texts <- Map.put(…)`, no fire in an `over`) may go.

## Merged from

- `an-if-whose-else-falls-through-after-a-returning-branch-replies-alike`
- `a-call-line-inside-an-if-branch-is-taken-as-the-branch-s-value`
- `a-silent-function-s-early-return-runs-what-follows-on-erlang-and-rust`
- `a-silent-function-s-lone-if-with-a-bare-return-compiles`
- `js-a-lambda-s-launch-of-an-own-silent-function-never-runs`
- `erlang-a-silent-function-firing-itself-past-a-guard-hangs`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-body-ends-alike-on-every-target` (the parent's branch), commits "Where a body ends is decided once"
and, for the send-back, "Where a body ends is decided once: a return no guard takes exits a catch", which
follows `fix-a-catch-s-body-has-less-code-than-a-body-on-every-target`'s commit, on which it is built (a
fixup of the first would not apply there: the siblings between change the same lines).

1. **An `else` beside a branch that returns** (src/type_infer.js `lowerBodyValues`, `branchReturns`): every
   other branch of an `if` with an `else` written last, a branch of which leaves, is given its `return`,
   so no target decides what a path falling out of it replies. A branch's value is returned; a bind's is
   its bound value, by notes/what-a-bind-evaluates-to-2026-12-06.md ("a body ending on a bind replies
   it", an `if` branch included), so `falls(false)` replies `2`, as js did (the user, 2026-12-29). A branch
   ending on a lone `if` (or a write, which a replying function can't hold) returns `()`, typed so
   (`fallsOutOfIf`, read by the typer and the lowering alike: `(Integer) | ()`), and a declared reply
   `()` isn't one of is refused, as for a lone `if`.
2. **A line that isn't its branch's last** runs as a statement on `main` already (`line!`, a nested
   branch, a writer called on an instance, a loop's body): tested, nothing to change.
3. **A silent function's bare `return`** (src/branch_order.js `lowerSilentBody`): lowered as a replying
   function's guard is. What follows is the `else` of the one branch that falls through; the `if` is a
   statement; a `return` ending its path is nothing. A lone `if`, one past statements, an `else if` chain,
   one nested in a branch; an actor's function, a class's, a local silent function.
   A `return` the guard's lowering can't take (more than one branch falls through, an `else`-side or
   nested guard, a loop's body) exits a void `catch #return` that is the body past its params' checks
   (`exitByLabel`, at the user's word, 2026-12-29), numbered (`#return1`) where the function writes the
   label; a lambda is silent by its bind's name (`f. = (b Boolean) -> { … }`). The `catch`'s body is a
   body on every target by `fix-a-catch-s-body-has-less-code-than-a-body-on-every-target`; rust writes a
   void `catch`'s lines as one body (`genRustLocals`), so a lambda bound in it and called later has code.
4. **A lambda's launch** (js `genFunctionBodyCode`): it had no code; it's sent as a body's is
   (`genLaunch`, shared by the three sites). Any other statement reaching that loop is an internal error
   (none does, in the suite). Rust's if-block takes a launch, which 3 can move into a guard's `else`.
   `over!`'s row on rust is `rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies`'s: its
   runtime test goes in with that child.
Tests: `__tests__/functions/body_ends.test.js` (1, 2, 3, 4's local lambda, every target; "where more
than one path falls past it, or in a loop, the return ends the call there" for the send-back);
`__tests__/front/functions/body_ends.front.test.js` (1's and 3's lowered forms, the type, the refusal;
"a silent function's return that isn't a guard");
`fileSpan` and `recur` in `__tests__/functions/recursion.test.js`. `site/board/board.bv`'s workarounds
are left as written: they run.

### Probed

Compiled on js, erlang and rust, on `main` (a2e511fa6) and the branch; run on all three where it compiles.

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `falls(false)` | `2` / refused ("An if block can't hold a Return") / `[]` | `2` |
| `else if` chain, a bind / a lone `if` falling out (`chain(2)`, `chain(3)`) | `5`, `re: null, ty: 'null'` / refused / `[]`, `[]` | `5`, `[]` (typed `(Integer) \| ()`) |
| a lone `if` ending an `else`, falling out | `re: null` / refused / `[]` | `[]` |
| a call's value ending an `else` | `5` each | `5` |
| `line!(true)`, nested branch, writer on an instance mid-branch, loop body | right each | right each |
| `early.(true)`, then `n` | no reply, `0` / `[]`, `1` / no reply, `1` | no reply, `0` |
| `lone.(true)` | no reply / refused / refused | no reply |
| guard past statements, `else if` chain, nested guard | js right; erlang replies `[]` and runs the rest; rust runs the rest | right each |
| a local silent function's guard (`lambdaGuard.`) | js right but its launch lost; erlang runs the rest; rust refused | right |
| a class's silent function's guard (`b.gd(true)...`) | js right; erlang and rust run the rest | right |
| `launch.` (a local lambda's `g...`), then `n` | js `0` / `1` / `1` | `1` |
| `over!` (`note(k + 100)...` in an `over`), then `n` | js `0` / `203` / refused | js, erlang `203`; rust refused (child 2) |
| `fileSpan(4)`, `recur(2)` | right each | right each |
| send-back: `elseGuard.`, `inner.`, `twoFall.`, `inLoop.` (as in the send-back's table) | js right; erlang and rust run past the `return` (e.g. `elseGuard.(false)`: `n` 10) | right each |
| send-back: a rebind, a destructure and a lambda's call past a `return` no guard takes (`lines.(3)`, `rebind.`, `rich.`) | js right; erlang and rust run past the `return` | right each (`15`; `4`, `8`, `8`; `305`) |
| send-back: a function writing `#return` itself (`ownLabel.`), a local lambda's `return` (`local.`), a class's (`b.gd2`) | js and erlang refused / rust refused ("An if block can't hold a Return") | `6`, `22`, `11` |
Gate: the 3,345 template sources the test files hold, compiled on each target on `main` and the branch.
Beside the new tests' own, 4 differ, of the kinds above: a silent guard's `return` gone (its rest the
`else`), a js lambda's launch sent, and a silent function with no `return` inlined (`silent_dot`).

## Sent back from review (2026-12-29)

Problem: `lowerSilentBody` (src/branch_order.js) lowers a silent function's guard only where the
`if`'s `then` exits and its chain's last `if` has no `else`. Every other shape is left as written,
so erlang and rust still decide where the call ends, against Expect 3 (and
notes/codegen-decides-nothing-2026-12-22.md). Done names two of them (more than one branch falling
through, a loop's body), files nothing, and leaves out the `else`-side guard and the guard nested in
a `then`.

```brevity
n *Integer = 0
@elseGuard. = (c Boolean) -> {
  if (c) { n <- 1 } else { return }
  n <- n + 10
}
@inner. = (c Boolean, d Boolean) -> {
  if (c) { if (d) { return } }
  n <- n + 100
}
@twoFall. = (k Integer) -> {
  if (k == 1) { return } else if (k == 2) { n <- 5 } else { n <- 7 }
  n <- n + 1
}
@inLoop. = (k Integer) -> {
  i *Integer = 0
  repeat while (i < k) {
    i <- i + 1
    if (i == 2) { return }
    n <- n + 1
  }
  n <- n + 1000
}
```

The same on `main` (a2e511fa6) and the branch: each step's own effect on `n`.

| Step | Expect | js | erlang | rust |
|---|---|---|---|---|
| `elseGuard.(false)` | nothing runs, no reply | right | replies `[]`, runs `+10` | runs `+10` |
| `inner.(true, true)` | nothing runs, no reply | right | replies `[]`, runs `+100` | runs `+100` |
| `twoFall.(1)` | nothing runs, no reply | right | replies `[]`, runs `+1` | runs `+1` |
| `twoFall.(2)`, `twoFall.(3)` | `n` 6, then 8 | right | `+1` dropped (5, 7) | `+1` dropped |
| `inLoop.(5)` | `n` 1, no reply | right | replies `[]` | replies `[]` |

Expect: a silent function's bare `return` ends the call in every shape, lowered once in the front
end.

1. In `lowerSilentBody`, lower each shape above: what follows the `if` goes into each branch that
   falls through (an `else` given one where there's none, a nested `if`'s fall-through included),
   and a `return` in a loop's body ends the call (lowered to an exit no target decides).
2. A runtime test of each, every target, in `__tests__/functions/body_ends.test.js`; a front test of
   each lowered form in `__tests__/front/functions/body_ends.front.test.js`.
3. src/codegen/rust/statements.js: `withoutTailReturns` sits between `genRustOverLoop` and its doc
   comment ("An `over` whose value is unused…"): put the comment back on its function.
4. The parent's `children:` names only this ticket and
   `rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies`: add
   `erlang-a-silent-function-firing-itself-past-a-guard-hangs` and
   `rust-a-writer-lambda-ending-in-a-statement-if-is-refused`, so the landing moves them to Done.
5. A fixup of this child's commit ("Where a body ends is decided once") on
   `t/a-body-ends-alike-on-every-target`, autosquashed, and the branch readied again (the full suite).

Answered (the user, 2026-12-29): `falls(false)` replies `2`, an assignment being a value; Expect 1 says so.
