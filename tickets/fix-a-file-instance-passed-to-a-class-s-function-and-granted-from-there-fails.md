---
created: 2027-01-02
after: fix-a-grant-from-a-class-s-function-to-a-file-instance-s-entry-doesn-t-build
---
# Fix: a file instance passed to a class's function and granted from there doesn't load on js, and on erlang its address isn't answered
Follow-up of `fix-a-grant-from-a-class-s-function-to-a-file-instance-s-entry-doesn-t-build` (review, 2027-01-02).

Problem: a class's function reading the file's instance as an outer name grants its entry as `#<:~C:1:[g]>`, answered there. The same instance passed in as a param and granted from there fails:
```brevity
use Svc = "./svc" as { put! (*Text, Text) => () }
C = () -> *{
  @log *List[Text] = []
  @[key Text] = { return "#{key}!" }
  set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
}
c = C()
K = () -> *{
  @kp! = (x C, k Text) -> { Svc.put!(*x[k], "v") }
}
kk = K()
@inClassParam! = (k Text) -> { kk.kp!(c, k) }
```
```
→ { id: '1', op: { 'inClassParam!': 'g' }, ty: 'Text', fr: 'c' }
js:     the program doesn't load: "Private field '#_wireOwn' must be declared in an enclosing class"
erlang: ← { op: { 'put!': ['#<:~C:1:[g]>', 'v'] }, to: './svc', fr: ':~K:1:kp!' }
        → $get at ':~C:1:[g]'   ← { ex: { $get: 'unhandled' } }
rust:   answered, re: 'g!'
```
An instance made in K's function (`d = C()`, granting `*d[k]`) fails alike. The front end's `held` flag is true for any name typed as a file class that isn't an outer read, a param included.

Expect: js loads and erlang answers the entry at its address, as rust does; runtime tests of a param and a local instance on every target.

## Waits on

`fix-a-grant-from-a-class-s-function-to-a-file-instance-s-entry-doesn-t-build` (Accepted, not landed, 2027-01-02): this is its follow-up, and its fix builds on that branch's. Started once it lands.
