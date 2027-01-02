---
created: 2026-12-31
branch: t/fix-a-cell-granted-to-another-file-s-function-fails-as-it-runs
---
# Fix: a cell granted to another file's function fails as it runs

From the review of `a-grant-reaches-a-callee-known-by-value-or-by-its-document` (2026-12-31). With an
inline document on `main` (748ed2e87); on `t/a-send-is-checked-against-its-shape` with the file's own
document too (it compiles there now). An entry (`*c[k]`) granted the same way is right.

Problem:

```brevity
use Svc = "./svc" as { inc! (*Integer) => () }
a *Integer = 0
@cell! = { Svc.inc!(*a) }
@get = { return a }
```

`./svc` is `@inc! = (n *Integer) -> { n <- n + 1 }`.

```
→ { id: '1', op: 'cell!', fr: 'c' }
js      ← { id: '1', ex: { 'cell!': 'error' }, to: 'c' }
erlang  ← { id: '1', op: { 'inc!': null }, ty: 'Integer', to: './svc', fr: ':cell!' }
rust    doesn't build
→ { id: 's1', op: '$get', to: ':a', fr: './svc' }
js, erlang  ← { id: 's1', ex: { '$get': 'unhandled' }, to: './svc', fr: ':a' }
```

Expect: the cell goes as its address and is read and written there, as an entry is
(notes/granted-entries-2026-12-01.md):

```
→ { id: '1', op: 'cell!', fr: 'c' }
← { id: '1', op: { 'inc!': '#<:a>' }, ty: '*Integer', to: './svc', fr: ':cell!' }
→ { id: 's1', op: '$get', to: ':a', fr: './svc' }
← { id: 's1', re: 0, ty: 'Integer', to: './svc', fr: ':a' }
```

on every target.

Tests: a runtime test, every target, beside `operators/grant_to_a_documented_file`.
