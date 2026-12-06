---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-object-in-an-arg-goes-out-as-its-in-memory-form-on-js
---
# Fix: an Object in a call's arg goes out in js's in-memory form

Found reworking `a-null-field-goes-on-the-wire-as-null`. On js,

```brevity
use Sink = "Sink" as { take (o: Object) -> () }
@send = {
  o Object = (1, 2, k: 3)
  Sink.take(:o)
  return 1
}
```

posts `op: [[{ o: { named: { k: 3 }, named_types: { k: null }, positional: [1, 2], positional_types: [null, null] } }], 'take']`
with `ty: [[{ o: 'Object' }]]`: the value isn't the wire's entry list (`[1, 2, { k: 3 }]`), and its
tag, `Object`, doesn't give its shape, so a receiver can't tell its named part (by
`notes/object-model-2026-12-02.md` a receiver unpacks by the `ty`, never by the value). A nested
Object needs its wire form and a tag that gives its shape (as a reply's do: `['Integer',
'Integer', { k: 'Integer' }]`). Check erlang and rust the same.

(Fixed beside it, on that branch: `:o`, a shorthand named arg, read the bare name `o` and not the
local's binding, so the send threw.)
