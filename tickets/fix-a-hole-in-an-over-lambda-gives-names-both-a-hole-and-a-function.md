---
created: 2026-12-31
---
# Fix: a hole in an `over` lambda gives "'@0' names both a hole and a function"

Found building the web board's cards (notes/web-board-rewrite-2026-12-31.md).

Problem:

```brevity
use document
use :p, :div = HTML
n *Integer = 3
xs *List[Integer] = [1, 2]
document.body().append!(<div>{ over(xs) (x Integer) -> <p>{{ n }}</p> }</div>)
```

fails to compile with `'@0' names both a hole and a function`. The hole reads only the actor's cell `n`.

Expect: it compiles. Each `<p>` shows `3`, and each replays to `4` when `n` is written. On every target.
