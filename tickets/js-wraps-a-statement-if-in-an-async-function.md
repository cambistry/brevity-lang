---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-wraps-a-statement-if-in-an-async-function
---
# js wraps a statement `if` in an async function

Raised in `a-lambda-s-captures-are-shared-by-overlapping-calls` (`f7ef4b2c`), not addressed there.
Confirmed 2026-12-05: this compiles, on js,

```brevity
n *Integer = 0
@go! = (k Integer) -> {
  if k > 0 { n <- k }
  m Integer = n
  return m
}
```

to

```js
(await (async () => {
let _ifv = null;
if (…) { this.#b_n = k__1; … }
return _ifv;
})());
```

An `if` standing as a statement has no value (`_ifv` stays null), yet each one is an async IIFE
awaited in place. Every `await` yields: work queued meanwhile runs in the middle of the handler,
between statements that read and write the actor's cells. That widened the window of the shared
captures bug, and of the double read in `fix-a-list-map-lambda-reading-captured-lists-gives-null`.

Want: a statement `if` compiles to a plain `if` (awaiting only the calls inside it that send), and
a bound `if` awaits only when a branch sends. Check `repeat while` and other block forms for the
same wrapper. Test: a handler whose statement `if` writes a cell, overlapped by a second message,
sees no interleaving it didn't ask for; the generated code is checked by behaviour, not text.
