---
created: 2026-12-29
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

1. **An `else` that falls through ends the body on a statement:** it replies `()`, as past a lone `if`.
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
