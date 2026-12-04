---
created: 2026-11-30
commit: https://github.com/cambistry/brevity-lang/commit/54b690359c133ad383e961dc650c3ee7d0916ca3
---
# Fix: a call with args to a function with no params compiles

Found in `a-mechanism-for-getting-the-from-key-of-an-incoming-message`.

```brevity
who = () { return "x" }
@g = { x Text = who("c"); return x }
```

Today: it compiles; the arg is dropped. A function with params checks the count: `who =
(a Text) …` called as `who("c", "d")` is `'who()' call doesn't match any function signature:
<Text>. Got 2 positional.`

Want: the same error for a function with none, on a direct call and through `self`.
