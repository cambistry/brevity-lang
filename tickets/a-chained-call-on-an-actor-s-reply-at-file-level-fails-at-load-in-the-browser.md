---
created: 2026-12-17
---
# A chained call on an actor's reply at file level fails at load in the browser

In a browser file, `document.body().append!(panel)` compiles, but the page fails to boot: `brevity.js bootstrap error: TypeError: child._receive is not a function`. Binding the reply first works:

```brevity
body = document.body()
body.append!(panel)
```

Repro: the README's live-template example with the last two lines joined, run through `loadTestPage` (found while writing root-readme-a-conception-of-the-language). Either the chained form should work, or the compiler should refuse it.
