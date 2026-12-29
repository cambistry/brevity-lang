---
created: 2026-12-17
---
# Fix: a chained call on an actor's reply at file level fails at load in the browser

Problem: in a browser file, `document.body().append!(panel)` compiles, but the page fails to boot: `brevity.js bootstrap error: TypeError: child._receive is not a function`.

Binding the reply first works today:

```brevity
body = document.body()
body.append!(panel)
```

Repro: the README's live-template example with the last two lines joined, run through `loadTestPage` (found while writing root-readme-a-conception-of-the-language).

Expect: either the chained form should work, or the compiler should refuse it (which isn't decided).
