---
created: 2026-12-31
branch: t/fix-a-hole-in-an-over-lambda-gives-names-both-a-hole-and-a-function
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

Also, with no hole at all in the lambda: a function whose body is a template with an `over` slot, beside a slot at the file's level, gives the same error.

```brevity
use document
use :div, :nav = HTML
xs *List[Integer] = [1]
document.body().append!(bar())
document.body().append!(<div>{ over(xs) (x Integer) -> <div>#{x}</div> }</div>)
bar = () -> <nav>{ over(xs) (x Integer) -> <div>#{x}</div> }</nav>
```

In `src/fn_arms.js` `markActor`, a lifted `@0` the walk doesn't reach keeps `:@0` from its name (`closures.get(f.name) ?? ':' + f.name`), and the walk numbers the file's own slot `:@0` too. Either alone compiles, and so does `bar` bound as a value.
