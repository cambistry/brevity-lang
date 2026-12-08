---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/unused-value-tests-cover-a-write-in-parens
---
# Unused-value tests: a write in parens, single-value `if`s, every message names its value

From review of `a-bare-lambda-mid-body-is-accepted-and-dropped` (accepted 2026-12-07 with this
follow-up). Its tests are `__tests__/functions/unused_values.test.js`.

- `(c <- n)` standing as a statement is the case that started it (an unused value,
  `notes/writes-are-one-way-2026-12-07.md`), and no test has it: add it, beside `(n + 1)`. And
  `(c <- n)` as a body's last line, where it's the reply and compiles.
- The tests write `if k == 1 { 5 } else { 6 }`: write a single value per branch as
  `if (k == 1) 5 else 6` (`notes/single-expression-if-2026-12-06.md`).
- A name or literal is named in the error (`'k' is a value, …`); arithmetic and a construction
  get "This line is a value, …". Name the value in every case (`'k + 2'`, `'T(a: 1)'`), as the
  others are.
