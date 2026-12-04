---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/534e8b74ffb30b59e7168affacd7cfec6acc68d0
---
# Fix: a silent send ending an `if` branch at a writer's tail is taken as a used value

```
start! = {
  if problem != "" {
    Process.error(text: problem)...
    Process.exit(code: 1)...
  } else { begin!() }
}
```

fails with "Cannot use the result of 'Process.error.()' — it is declared as silent (return .)".
A writer (`!`, no declared type) returns self, so the `if` ending it is a statement and its
branches' last expressions are unused (`UNUSED_TAILS` in `src/validate.js` covers an `if` used as
a statement mid-body, not one at a writer's tail). Worked around in `kanban/bv/__main__.bv` with
`refuse!`.
