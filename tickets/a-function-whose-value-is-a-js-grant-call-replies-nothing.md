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

## Rechecked (2026-12-29, `main` 22b94877c)

The type is right on `main`: `one` and its call are `Text` in the tree, written or not. The fault is in
the js generated for `one`: its reply, held whole, isn't awaited, where the typed form's is.

```js
BvObject.whole(this.#_read(_bv_ans, …, "JS", …))         // (x Text) -> eval(…)
BvObject.pack(await this.#_read(_bv_ans, …, "JS", …))    // (x Text) : Text -> eval(…)
```

So it's under `a-call-used-as-a-value-is-its-one-value`: a call arriving as something other than its value.

## Closed (2026-12-29)

Merged into `in-the-page-a-call-isn-t-its-value`.
