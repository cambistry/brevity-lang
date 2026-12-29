---
created: 2026-12-09
---
# Fix: a rest param after another param errors on js and takes the args whole on erlang and rust

Found working `a-rest-param-replied-whole` (2026-12-09). On `main` 0488280b.

Problem:

```brevity
@guarded = (n Integer, ...xs) -> {
  if n > 0 { return xs }
  return 0
}
```

sent `[[1, 'x'], 'guarded']`: js replies `ex: error`; erlang and rust reply `[1, 'x']`, the args
whole (a handler's rest takes the args whole: `BvObject::args(&payload, …)`, erlang's
`{Xs_pos, Xs_named}`), `n` among them.

Expect: the three agree, with a test; on which reply is not decided.

Decide: what a rest after another param holds: the args whole, or those after the params before it.

## Closed (2026-12-29)

Every program here is a compile error: a rest param takes its type, and no rest param compiles until gathering is built (notes/rest-param-takes-its-type-2026-12-23.md). What a rest holds, and its tests on every target, are `lists-spread-into-and-gather-from-tuples`'s. Its question is decided there: a rest after a param holds the positionals left.
