---
created: 2026-12-09
---
# Erlang: a call on an actor replied through anything goes to null

Found working `erlang-an-untyped-bind-of-an-anything-param-sends-it-as` (2026-12-09). On `main`
0488280b.

```brevity
Box = *{ @get = { return 2 } }
@bare = (an Anything) -> { return an }
@c = {
  b = Box()
  w = @bare(b)
  return w.get()
}
```

Js replies `2`. Erlang sends `{ op: 'get', to: null }`: the bind of the call's reply, an actor
(`@bare(b)` replies `#<:~Box:1>`, tagged `:~Box`, on both), holds nothing it can call. A test on
every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `program: a call on an actor replied through anything`
