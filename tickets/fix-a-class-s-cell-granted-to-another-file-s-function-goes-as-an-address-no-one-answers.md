---
created: 2027-01-02
after: fix-a-cell-granted-to-another-file-s-function-fails-as-it-runs
---
# Fix: a class's cell granted to another file's function goes as an address no one answers
Follow-up of `fix-a-cell-granted-to-another-file-s-function-fails-as-it-runs` (review, 2027-01-02).

Problem: a file's cell granted to another file's function works on every target. A class's cell granted the same way goes out as the file's address, which no one answers:
```brevity
use Svc = "./svc" as { inc! (*Integer) => () }
K = () -> *{
  n *Integer = 0
  @g! = { Svc.inc!(*n) }
  @get = { return n }
}
kk = K()
@go! = { kk.g!() }
@get = { return kk.get() }
```
```
→ { id: '1', op: 'go!', fr: 'c' }
← js, erlang, rust: { id: '1', op: { 'inc!': '#<:~n>' }, ty: '*Integer', to: './svc', fr: ':~K:1:g!' }
→ $get / $set at ':~n' or ':~K:1:~n'   ← ex: 'unhandled'
→ { op: 'get' }                        ← re: 0
```

Expect: the grant names the instance's cell (`#<:~K:1:~n>`), answered there: `$set` of 5 then `get` replies 5. Runtime tests on every target.

## Waits on

`fix-a-cell-granted-to-another-file-s-function-fails-as-it-runs` (Accepted, not landed, 2027-01-02): this is its follow-up, and its fix builds on that branch's. Started once it lands.
