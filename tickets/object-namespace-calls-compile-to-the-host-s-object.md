---
created: 2026-12-01
---
# Fix: an unknown `Object.f(…)` compiles to a send to JS's own `Object`

Found 2026-12-01 checking for `Object.has`. On `main`, js:

```brevity
@f = { o Object = (a: 1); b Boolean = Object.zork(o, "a"); return b }
```

compiles, as `await this.#childSend(Object, [[o__1, "a"], "zork"], ":f")`: a message to
JavaScript's global `Object`, not to anything Brevity knows. `Object` has no namespace functions
(`__tests__/core_types/methods.md`), so every `Object.f(…)` is accepted and goes nowhere. Silent
acceptance (`memory/compiler.md`). Not checked on erlang and rust.

Want: a call to a function `Object` doesn't have is a compile error, as an unknown `List.f` or
`Text.f` is, on every target; and no core type's name compiles to a host global. Test: an unknown
`Object.f(…)` and `Object.zork` both fail to compile.
