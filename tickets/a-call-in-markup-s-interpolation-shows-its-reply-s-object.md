---
created: 2026-12-27
---
# Fix: A call in markup's `#{…}` shows its reply's object

Found probing `the-brevity-board-polls-the-branch-and-keeps-a-local-copy` (2026-12-27); `main`
alike, and before bfda7852c.

Problem: in the page, a call of the program's own function inside markup's `#{…}` puts `[object
Object]` in the text: the call's reply, not its one value. A bound value shows; in a Text's `"#{…}"`
the same call answers right (js and erlang).

```brevity
use document
use :p = HTML
body = document.body()
g = (k Text) -> {
  if (k == "z") { return "none" }
  return k
}
h = (k Text) -> if (k == "z") "none" else k
x Text = g("a")
body.append!(<p id="r">#{g("a")} #{g("z")} #{h("a")} #{x}</p>)
\ [object Object] [object Object] [object Object] a      (expect: a none a a)
```

Expect: a call in markup's `#{…}` shows its one value, guarded and plain alike, with a dom test.

## Closed (2026-12-29)

Merged into `in-the-page-a-call-isn-t-its-value`.
