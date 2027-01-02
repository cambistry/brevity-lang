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

## Done

Commit 5d474e786 on `t/fix-a-cell-granted-to-another-file-s-function-fails-as-it-runs`.

- **Cause:** two gaps. src/entry_grants.js took a call as granting only where a `RefArg` was its arg itself; a member call (`Svc.inc!(*a)`) wraps each arg (`{ expr }`), as its check for an `EntryGrant` already allowed. So `*a` went as a bare ref: the value (erlang `null`), an error on js, no build on rust. And no target answered a cell's op at its address from outside: a protected cell (`~a`) is its owner's alone.
- **Fix:** the grant pass takes a wrapped `RefArg` as a grant, so `*a` is its `CellAddress`, `#<:~a>`. Each runtime notes a cell of its own whose address leaves tagged `*T` or `&T` and answers its ops at that address from then on, as it does a function value of its own that has left (`#_fnOut`): reads for either, `$set` only for `*`. js `#_cellOut`; erlang `{bv_cell_out_, Name}` in `bv_fn_note_`/`bv_fn_admit_`; rust `*~a` or `&~a` in `fn_out`, via `bv_fn_note`/`bv_fn_admit`.
- **Address:** `#<:~a>`, where the ticket wrote `#<:a>`: a granted cell's address is its protected label (notes/granted-entries-2026-12-01.md, `#<:~count>`), and `:a` would be a public `@a`.
- **Tests:** `__tests__/operators/cell_granted_to_another_file.test.js`: the grant, `./svc`'s `$get` (0) and `$set` (1) at `:~a`, its reply, then `get` reads 1; and `b`, not granted, refused at `:~b`. `__tests__/front/operators/cell_granted_to_another_file.front.test.js`: the arg is `CellAddress a`. The ticket's "beside `operators/grant_to_a_documented_file`" names no file on `main`.
- **Filed:** `fix-a-cell-passed-bare-to-another-file-s-ref-param-goes-as-its-value` (Exterminate): `Svc.look(b)` to a `&Integer` param goes as `5`, on every target. The `&` admission here answers it once the grant is made.

### Probed

| Case | js | erlang | rust | browser |
|---|---|---|---|---|
| `cell!`: the post | `op { 'inc!': '#<:~a>' }, ty '*Integer'` | the same | the same | (test) the same |
| `$get` at `:~a` from outside | `re 0` | `re 0` | `re 0` | (test) |
| `$set 3` at `:~a`, then `get` | `re '#<:~a>'`, then 3 | the same | the same | (test) |
| `$get` at `:~b`, not granted | `unhandled` | `unhandled` | `unhandled` | (test) |
| `Svc.look(b)`, bare to `&` | `look: 5` (filed) | the same | the same | not probed |
| `cell_granted\|grant\|entry\|cell_address\|function_value\|protected\|members_table\|cam/`, 4 targets | 20502 passed, shuffled | | | |
