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
