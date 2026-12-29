---
created: 2026-12-01
---
# Design: return types on lineal bodies

From `return-types-in-the-function-header` (the user, 2026-12-01: deferred). The note
(`notes/return-types-in-the-header-2026-11-25.md`, Open questions) asks where `: Type` goes in a
lineal function:

```brevity
@create!
  =
  title Text, status Text
  =
  …
```

Expect: not decided.

Options: on the line that closes the params (`= : Text`), on a line of its own between the params
and the second `=`, or after the name (`@create! : Text`).
