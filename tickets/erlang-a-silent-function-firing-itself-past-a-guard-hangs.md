---
created: 2026-12-29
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
