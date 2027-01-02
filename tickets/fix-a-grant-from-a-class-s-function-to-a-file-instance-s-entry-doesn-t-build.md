---
created: 2026-12-31
branch: t/fix-a-grant-from-a-class-s-function-to-a-file-instance-s-entry-doesn-t-build
---
# Fix: a grant from a class's function to a file instance's entry doesn't build

From the review of `a-grant-reaches-a-callee-known-by-value-or-by-its-document` (2026-12-31). With an
inline document on `main` (748ed2e87) and on `t/a-send-is-checked-against-its-shape`, and with the
file's own document on the branch. The same grant from a file's handler is right.

Problem:

```brevity
use Svc = "./svc" as { put! (*Text, Text) => () }
C = () -> *{
  @log *List[Text] = []
  @[key Text] = { return "#{key}!" }
  set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
}
c = C()
K = () -> *{
  @k! = (k Text) -> { Svc.put!(*c[k], "v") }
}
kk = K()
@inClass! = (k Text) -> { kk.k!(k) }
```

js: `SyntaxError: Private field '#_wireOwn' must be declared in an enclosing class`; erlang: `variable
'C' is unbound`; rust: `cannot find value 'c' in this scope`.

Expect: it builds on every target, and

```
→ { id: '1', op: { 'inClass!': 'g' }, ty: 'Text', fr: 'c' }
← { id: '1', op: { 'put!': ['#<:~C:1:[g]>', 'v'] }, ty: ['*Text', 'Text'], to: './svc', fr: ':~K:1:k!' }
```

the entry going as the file instance's address, as from a handler. Which actor holds the entry is the
front end's, by the name's binding.

Tests: a runtime test, every target, beside `operators/grant_to_a_documented_file`.
