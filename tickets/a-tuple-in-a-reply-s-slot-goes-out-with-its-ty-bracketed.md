---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-tuple-in-a-reply-s-slot-goes-out-with-its-ty-bracketed
---
# Fix: a tuple in a reply's slot goes out with its `ty` bracketed

Found reviewing `a-function-value-or-tuple-given-to-an-instance-s-anything-param` (2026-12-19).
js and erlang on `main` (e3078268); rust too on that branch (`main`'s rust: `['Tuple', 'Integer']`).

Problem:

```brevity
Box2 = *{
  @two = (x Anything, k Integer) -> (x, k + 1)
}
@destr = {
  b = Box2()
  v, k = b.two((a: 1, b: "x"), 4)
  return v, k
}
```

Replies `re: [{ a: 1, b: 'x' }, 5], ty: [[{ a: 'Integer', b: 'Text' }], 'Integer']`.

Expect: `ty: [{ a: 'Integer', b: 'Text' }, 'Integer']`. `ty` reduces `[T]` to `T` everywhere
(notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md).

## Expect

- The slot's `ty` is the tuple's shape, unbracketed, on every target, with a runtime test; also
  the tuple returned straight from a handler beside another value.

## Done

`ty` reduces `[T]` to `T` everywhere (notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md); a
reply of several slots reduced its own list but not each slot's tag, so a Tuple slot of one entry
list (`(a: 1, b: "x")`, its shape `[{ a, b }]`) went out bracketed while its value went out
collapsed. Each slot's tag is reduced as the reply goes out:

- js: `_bv_own_tags`, its branch for a list of slots (src/codegen/javascript/runtime/wire.js).
- erlang: `bv_msg_tagged_`'s branch for a tuple of slots, `bv_slot_ty_` (src/codegen/erlang/preambles.js).
- rust: `bv_reply`, the wire's reply (src/codegen/rust/types.js). Reducing in `bv_tagged`, which
  in-program values go through too, broke a Tuple named like a List's cell; `bv_reply` is the
  wire's alone.
- rust also didn't build the Tuple written out beside a value (E0382): its slot's tag read the
  local after the reply had moved it; it's read from the reply (src/codegen/rust/statements.js).

Test: `__tests__/values/values_describe_themselves.test.js`, "a Tuple in a reply's slot is typed by
its shape: from an instance's reply taken apart, and returned beside a value", every target.

### Probed

| Shape | `main` js / erlang / rust | branch, every target |
|---|---|---|
| the ticket's: `v, k = b.two((a: 1, b: "x"), 4)`, `return v, k` | `ty: [[{ a, b }], 'Integer']` / the same / the same | `ty: [{ a: 'Integer', b: 'Text' }, 'Integer']` |
| `return (a: 1, b: "x"), 5` | bracketed / bracketed / E0382 | unbracketed, `re: [{ a: 1, b: 'x' }, 5]` |
| a Tuple named as a List cell, a term of one and two fields (the file's) | pass | unchanged |
| the rest of the suite | | full js green |

## Sent back from review (2026-12-19)

Positional slots go out unbracketed on every target (`destr`, `tupleBeside`, three slots, a forward,
an `Anything` cell).

Problem: a named slot still goes out bracketed while its `re` collapses:

```brevity
@named = { return (p: (a: 1, b: "x"), k: 5) }
```

| | `main` | branch |
|---|---|---|
| js / erlang / rust | `ty: { k: 'Integer', p: [{ a: 'Integer', b: 'Text' }] }` | the same |

Expect: `ty: { k: 'Integer', p: { a: 'Integer', b: 'Text' } }` (`ty` reduces `[T]` to `T`
everywhere). The branch reduced only the list-of-slots branch: js `_bv_own_tags`, erlang
`bv_slot_ty_`, rust `bv_reply`'s array arm.

### Before readying again

1. A named slot's tag reduced from `[T]` to `T`, the map branch of each, js, erlang and rust.
2. A `named` step in the same test, every target:
   `re: { k: 5, p: { a: 1, b: 'x' } }, ty: { k: 'Integer', p: { a: 'Integer', b: 'Text' } }`.

## Closed (2026-12-29)

A slot never holds a tuple (notes/tuples-don-t-nest-2026-12-24.md): both programs are compile errors, so no such reply goes out.
