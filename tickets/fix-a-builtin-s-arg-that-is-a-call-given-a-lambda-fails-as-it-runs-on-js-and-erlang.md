---
created: 2026-12-30
branch: t/fix-a-builtin-s-arg-that-is-a-call-given-a-lambda-fails-as-it-runs-on-js-and-erlang
---
# Fix: a builtin's arg that is a call given a lambda fails as it runs on js and erlang

From the review of `fix-a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs` (2026-12-30). On `main`
(748ed2e87) and `t/a-dynamic-value-is-read-by-what-it-is` alike. Not
`fix-a-call-replying-one-named-value-given-to-a-builtin-compiles-and-fails-as-it-runs`: this reply is unnamed.

Problem:

```brevity
run = (f Function) -> { return f() }
@l = () -> Text.size(run(() -> "xbbx"))
@bound = () -> {
  r Text = run(() -> "xbbx")
  return Text.size(r)
}
```

```
→ { id: '1', op: 'l', fr: 'c' }
js, erlang  ← { id: '1', ex: { l: 'error' }, to: 'c' }
rust        ← { id: '1', re: 4, ty: 'Integer', to: 'c' }
→ { id: '2', op: 'bound', fr: 'c' }
js, erlang  ← { id: '2', re: 4, ty: 'Integer', to: 'c' }
```

Expect: `@l` replies 4 on every target, as `@bound` does.

Tests: a runtime test, every target, beside `__tests__/core_types/regex_patterns.test.js` or the builtins'.

## Done

Commit b166ccdba on `t/fix-a-builtin-s-arg-that-is-a-call-given-a-lambda-fails-as-it-runs-on-js-and-erlang`.

- **Cause:** src/as_check.js `oneValueOf` reads a built-in's arg that is an own call into the call's type (`oneTy`). `run`'s reply is `Anything`, which has no descriptor, so the arg went to the built-in as the reply whole: an error on js and erlang, and on js `List.size(run(() -> [1, 2, 3]))` replied 1. **Fix:** such a call is read as `Anything`, its descriptor `'Anything'`, as `descFor` gives one.
- **Found on the way, rust:** the ticket's file didn't build on rust on `main`. `@bound`'s `run(() -> "xbbx")` is inlined (`handleTypedBind_ActorFnCall`), and its value, the lambda's literal, was a `&str` in a `String` bind. In the inline branch of `genExprResolvingFunctions`, a text literal value is now `.to_string()`. The ticket's "rust replies 4" was `@l` alone.
- **Tests:** `__tests__/functions/anything_call_as_built_in_arg.test.js` (every target): `Text.size`, `Text.upper` and `List.size` of `run(…)`, and `@bound`.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `Text.size(run(() -> "xbbx"))`, main | error | error | file doesn't build (`@bound`) |
| `Text.upper(…)`, `List.size(run(() -> [1, 2, 3]))`, main | error, 1 | error, error | file doesn't build |
| all, branch | 4, XBBX, 3; bound 4 | same | same |
| 2 built-in-arg test files, 4 targets; front; js; rust `functions/\|lambda\|inline` | 32, 6048, 5140, 5140 passed, shuffled | | |
