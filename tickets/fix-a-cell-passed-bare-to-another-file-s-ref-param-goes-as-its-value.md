---
created: 2027-01-02
after: fix-a-cell-granted-to-another-file-s-function-fails-as-it-runs
---
# Fix: a cell passed bare to another file's `&` param goes as its value

Found working `fix-a-cell-granted-to-another-file-s-function-fails-as-it-runs`.

Problem:

```brevity
use Svc = "./svc" as { look (&Integer) => () }
b *Integer = 5
@lend! = { Svc.look(b) }
```

```
→ { id: '1', op: 'lend!', fr: 'c' }
js, erlang, rust  ← { id: '1', op: { look: 5 }, ty: 'Integer', to: './svc', fr: ':lend!' }
→ { id: 's1', op: '$get', to: ':~b', fr: './svc' }
js, erlang, rust  ← { id: 's1', ex: { '$get': 'unhandled' }, to: './svc', fr: ':~b' }
```

Expect: a cell passed bare to a `&` param is granted, read live (notes/granted-entries-2026-12-01.md,
"What the caller grants of its own"), on every target:

```
← { id: '1', op: { look: '#<:~b>' }, ty: '&Integer', to: './svc', fr: ':lend!' }
→ { id: 's1', op: '$get', to: ':~b', fr: './svc' }
← { id: 's1', re: 5, ty: 'Integer', to: './svc', fr: ':~b' }
```

and a `$set` there refused. The runtimes' admission of a granted cell (`#_cellOut`, `bv_cell_out_`,
`fn_out`'s `&~b`) already answers reads only for an `&` grant; the grant itself isn't made (the call
site in src/entry_grants.js sees a bare `Identifier` arg).

Tests: a runtime test, every target, beside `operators/cell_granted_to_another_file`.
