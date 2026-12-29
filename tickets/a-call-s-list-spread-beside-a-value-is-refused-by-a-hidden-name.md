---
created: 2026-12-29
---
# Fix: a call's List spread beside a value is refused by a hidden name

Found working `a-place-for-one-value-takes-several-or-none` (2026-12-29).

Problem: the refusal names the local the spread's value is held in, not the call written.

```brevity
mk = () -> [1, 2]
@spread = { return 1, ...mk() }      \ '...__spread1' spreads a List, whose length is known only as it runs
```

`src/placed_spreads.js` holds the call in `...__spreadN = mk()` before the reply, and the reply's
field is read again from its name in `src/as_check.js` (`mergeSpreads`, `nameRead`), so nothing on
the read leads back to the call.

Expect: "'...mk()' spreads a List, whose length is known only as it runs: a tuple spreads", as a
name's spread says '...xs'.
