---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-call-on-an-actor-replied-through-anything-goes-to-null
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

## Done

On `t/erlang-a-call-on-an-actor-replied-through-anything-goes-to-null`.

- Erlang took a name of anything for an address (`holdsAddress`), so a call on it was sent to
  `bv_to_addr_` of what it held; our own instance, a pid, has no address, so it went to `null`.
  A name of anything may hold either: a call on it goes through `bv_held_send_`, which runs one
  of ours here and sends an address out (`heldAnything`, `genHeldSend`, src/codegen/erlang/
  expressions.js; both call paths, the body's and `genDotCallAwait`). `bv_held_reply_` takes the
  value as a `bv_dyn` holds it.
- Tests, `functions/reply_untyped_names.test.js`, "a call on an actor replied through anything
  reaches it": ours bare (`2`), with an arg (`7`), and another's address (sent to `ext`), every
  target. The matrix row passes (`types/reply_shapes`).

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| handler: `w = @bare(b)`, `w.get()` (ticket) | `2` / sent to `null` / `2` | `2` / `2` / `2` |
| the same, `w.add(5)` | `7` / sent to `null` / `7` | `7` / `7` / `7` |
| an address param through `@bare`, `w.get()` | sent to `ext`, all | the same |
| in a lambda capturing `b` | `2` / sent to `null` / sent to `box/1` | `2` / `2` / sent to `box/1` |
| a class's function, `an.get()` of its anything param | `2` / sent to `null` / `2` | `2` / `2` / `2` |

Rust's lambda case is filed: `rust-a-call-in-a-lambda-on-an-actor-replied-through-anything-goes-out-on-the-wire`.
Not probed: a named-arg call, a guard reply (the same send path as the tail).
