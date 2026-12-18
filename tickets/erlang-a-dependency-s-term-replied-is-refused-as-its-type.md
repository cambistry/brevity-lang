---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-dependency-s-term-replied-is-refused-as-its-type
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

## Done

On `t/erlang-a-dependency-s-term-replied-is-refused-as-its-type`.

- The reply comes in held with the tag it came with (`{bv_dyn, <<"abc">>, <<":Note">>}`), a tag
  this program doesn't know. `bv_object_typed_` reads such a reply as the type the call declares,
  and built the term from the held value, tag and all: its field held `{bv_dyn, …}`, not Text, so
  `as Svc::Note` refused it. The value is taken from its holding first (`bv_undyn_`,
  src/codegen/erlang/preambles.js).
- Tests, `types/type_wire_text.test.js`, "a typed value a dependency replies or publishes": bound
  untyped, to its type and through `as`; replied on whole; in a lambda. Every target.

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `n = Svc.note()`, `(t) = ...n` (ticket) | `3` / "as Svc::Note: got ./svc:Note" / `3` | `3`, all |
| `n Svc::Note = Svc.note()` | the same | `3`, all |
| `n = Svc.note() as Svc::Note` | the same | `3`, all |
| `return n`, the term whole | `"abc"` `./svc:Note` / refused, the same / `"abc"` | `"abc"` `./svc:Note`, all |
| in a lambda | `3` / `ex: error` / `3` | `3`, all |
| in a class's function | `3` / `ex: error` / `3` | `3`, all |
| `:Memo { title }`, replied alone, `m.title` | `3`, all | `3`, all |
