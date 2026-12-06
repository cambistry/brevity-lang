---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-sub-handler-takes-a-remote-s-typed-value-on-erlang-and-rust
---
# Fix: a `sub` handler should take a remote's typed value on erlang and rust

Found in `top-ticket-line-of-the-last-three-board-columns-is-offset`. On erlang and rust a
dependency's typed value published to a `sub` handler isn't read: the handler's param holds
nothing usable (rust panics `as Text: got null` destructuring it; erlang answers `error`). js
takes it, and its Text fields come in plain.

```js
const remotes = [{ path: './svc', service: {
  public: { note: [{ re: [':Note'], writes: false }] },
  types: { ':Note': ['Text'] },
} }];
```

```brevity
use Svc = "./svc"
last *Svc::Note = Svc::Note("")
@watch. = { sub Svc.note, (n Svc::Note) -> { last <- n } }
@size = () -> {
  (t) = ...last
  return Text.size(t)
}
```

`watch.`, then `{ id: '1', re: [['a\\\\b']], ty: [':Note'], from: './svc:note' }` (the publish's
own tag, `:Note`, read as `./svc:Note`), then `size` replies `3`: the wire's `\\` one
backslash. Add it to `__tests__/types/type_wire_text.test.js` as a describe of its own, on
every target, with a List param (`List[Svc::Note]`) beside it.

## Also (review of `top-ticket-line-…`, 2026-12-06)

That ticket's other js fix has no compiler test: a List passed as its cells (`{ head, tail }`,
as actors in one process carry it) now has its Text escaped going out and unescaped coming in
(`src/codegen/javascript/runtime/wire.js`). Add a test, on every target: a List of Text holding
`\` and `#<…>` passed between two actors of one process, its sizes read at the receiver (`a\b`
is 3).
