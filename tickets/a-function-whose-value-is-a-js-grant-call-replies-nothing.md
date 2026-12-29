---
title: A function whose value is a JS grant call replies nothing, unless its type is written
created: 2026-12-27
---
# Fix: A function whose value is a JS grant call replies nothing, unless its type is written

Problem: in the page (`use :eval = JS`), a function whose whole value is `eval(…)` replies nothing:
binding its call fails at boot with `'asraw10_a': the destructure got 0 values for 1`.

```brevity
use :eval = JS
one = (x Text) -> eval("'p:' + '#{x}'")
a Text = one("q")
```

The same with no params (`() -> eval("'n'")`). Writing the reply's type works: `one = (x Text) :
Text -> eval(…)`, as does binding it first (`r Text = eval(…)` then `return r`). The same on `main`.

Expect: a call's reply is forwarded as its tuple wherever it stands as the reply
(notes/every-name-is-typed-2026-12-08.md): the grant's reply type should be the function's, as any
call's is, not need writing.

Found writing the Brevity board.
