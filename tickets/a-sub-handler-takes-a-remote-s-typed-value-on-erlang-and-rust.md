---
created: 2026-12-06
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
