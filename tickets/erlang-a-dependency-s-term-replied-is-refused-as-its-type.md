---
created: 2026-12-16
---
# erlang: a dependency's term, replied, is refused as its own type

Found readying `typed-tree-rust-values-describe-themselves`. The same on `main`; js and rust
take it.

```brevity
use Svc = "./svc"          // public: note () -> :Note; types: :Note(Text)
@asked = () -> {
  n = Svc.note()
  (t) = ...n
  return Text.size(t)
}
```

Sent `{ id: '1', re: 'abc', ty: ':Note', to: ':asked', fr: './svc' }` for the call, erlang replies
`ex: { asked: "as Svc::Note: got ./svc:Note" }`: the reply's tag, read under its sender
(`./svc:Note`), isn't taken for `Svc::Note`, the type the call declares. A subscription's
publish of the same type is taken (`__tests__/types/type_wire_text.test.js`, "a typed value a
dependency replies or publishes"); a List of a dependency's terms bound to its type is too.

## Work

- erlang takes a dependency's own type, replied, as the type it is: bound untyped, bound to
  its type, and through `as`.
- A row in `__tests__/types/type_wire_text.test.js`, every target.
