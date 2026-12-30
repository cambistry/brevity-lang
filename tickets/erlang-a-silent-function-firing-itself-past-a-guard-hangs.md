---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-silent-function-firing-itself-past-a-guard-hangs
---
# Fix: erlang: a silent function firing itself past a guard hangs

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

Expect: `v!` replies `re: 6, ty: 'Integer'` on every target. Rust not probed.

Tests: a runtime test beside "a silent function fires itself" in `__tests__/functions/silent_dot.test.js`.

## Closed (2026-12-29)

Merged into `each-target-decides-where-a-body-ends`.

## Done

On `t/a-body-ends-alike-on-every-target` (the parent's branch). The fix is
`each-target-decides-where-a-body-ends`'s: a silent function's bare `return` is lowered in the front
end (src/branch_order.js `lowerSilentBody`), what follows the guard its `else`, so no target decides
where the call ends. This child's commit, "A silent function fires itself past a guard", is its test:
"a silent function fires itself past a guard" in `__tests__/functions/silent_dot.test.js`
(`addPast.`, `@firedPastGuard!`), `re: 6, ty: 'Integer'` on every target.

### Probed

Run on js, erlang and rust, on `main` (a2e511fa6) and the branch.

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| a file-level silent function firing itself past a guard (the ticket's `add.`) | `6` / hangs / no reply | `6` |
| the same bound in a body (`more.`) | `6` / crashes / refused ("An if block can't hold a Return statement") | `6` |
| two guards, one firing itself before its `return` (`two.`) | `14` / crashes / refused (a launch in a loop's body) | `14` |
