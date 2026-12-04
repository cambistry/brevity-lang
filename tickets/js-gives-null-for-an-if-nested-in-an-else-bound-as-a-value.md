---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/91bd84dbe4f4015a20b4f89b6b7864da213c9d84
---
# Fix: js gives null for an `if` nested in an `else`, bound as a value

Found building `the-board-s-terminal-views-and-keys`. On js, an `if` in the block of an `else`,
where the whole is a bind's value, gives `null`. erlang and rust give the value; as a function's
last expression js gives it too.

```brevity
@nested = (a Integer, b Integer) {
  r Integer = if a < 0 { 0 } else { if a > b { 1 } else { 2 } }
  return r
}
```

`@nested(5, 3)` should reply `re: [1]`, `ty: ['Integer']`; js replies `re: [null]` (and a call
given it fails `as Integer: got null`). Written `else if`, it is right.

Want: the inner `if`'s value is the branch's, on js, with a test on all three targets.
`kanban/bv/view.bv` writes `else if` chains.
