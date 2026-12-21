---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-instance-s-function-value-replied-out-of-the-file-is-text-on-erlang-and-rust
---
# An instance's function value replied out of the file is Text on erlang and rust

Found probing `a-group-s-address-from-outside-is-unhandled` (2026-12-20). On `main` (81e3ba5e3) and
that branch alike.

```brevity
Box = () -> *{
  @mk = {
    g = ((x Integer) -> x + 10, else -> 0)
    return &g
  }
}
b = Box()
@boxed = { return b.mk() }
```

| target | `boxed` replies |
|---|---|
| js | `re: '#<:~Box:1:mk:@0>'`, `ty: ['%f', { args: ['Integer'], … }, { args: ['Anything'], … }]` |
| erlang | `re: '\#<:~Box:1:mk:@0>'`, `ty: 'Text'` |
| rust | `re: '\#<:mk:@0>'`, `ty: 'Text'` (unrooted too) |

On erlang and rust the value loses its type on the way out, and is escaped as Text; rust drops its
root path as well.

Related: `a-request-to-an-instance-s-function-value-runs-the-file-s-lambda`,
`a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`.

Want: js's reply on every target, with a test.

## Done

- `isDynamicTy` (`src/codegen/ty_tags.js`): a `%f` tag is never dynamic. A function's type is its
  tag whatever its args take, and the overload's `else -> 0` takes `Anything`, so erlang and rust
  read `b.mk()`'s reply untyped and it went out as Text.
- Rust (`expressions.js`, `FnAddress`): every `#<:…>` address of an actor's own goes through
  `rustOwnFn` (`bv_own_fn`), so an instance's overload (`#<:mk:@0>`) is rooted as a single
  lambda's is (`#<:~Box:1:mk1:g>`).
- Test `__tests__/cam/instance_function_values.test.js`: an overload handed out by `return` and
  as the tail, and a single lambda, on every target.

### Probed

Run on js, erlang and rust, `main` (origin/main at the branch point) beside the branch.

| shape | main js | main erlang | main rust | branch (all three) |
|---|---|---|---|---|
| `return b.mk()` (instance's overload) | `#<:~Box:1:mk:@0>`, `%f` | `\#<:~Box:1:mk:@0>`, Text | `\#<:mk:@0>`, Text | `#<:~Box:1:mk:@0>`, `%f` |
| `b.mk()` as the tail | same as above | Text | Text, unrooted | `#<:~Box:1:mk:@0>`, `%f` |
| `k = b.mk(); return k` (untyped bind) | `%f` | Text | Text, unrooted | `#<:~Box:1:mk:@0>`, `%f` |
| `A.mk()` (a singleton's overload) | `#<:~A:mk:@0>`, `%f` | Text | `\#<:mk:@0>`, Text | `#<:~A:mk:@0>`, `%f` |
| `k = b.mk(); return k(5)` | 15 | 15 | `ex: as Integer: got null` | 15 |
| the file's own overload (control) | `#<:own:@0>`, `%f` | same | same | same |

Not probed: a typed bind (an overload's type as a name's annotation), and positional or named
args into the call through it beyond one positional. The lambda an instance passes as an arg is
`a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`'s, untouched here.

## Sent back from review (2026-12-20)

`b.mk()` goes out `%f`, rooted, every target. One regression, erlang and rust: `isDynamicTy`
false for every `%f` sends a function value out with its declared type where it's wider than the
value.

```brevity
g5 = () -> 5
id = (f () -> (Anything)) -> f
@viaId = { return id(&g5) }
```

main erlang and rust: `ty: ['%f', { re: ['Integer'], writes: false }]` (the value's); branch:
`re: ['Anything']`. A `ty` is the value's real type, never `Anything`
(notes/every-name-is-typed-2026-12-08.md). The overload's `args: ['Anything']` (its `else`) is
its real type and is right.

1. Keep the value's own tag where the declared function type is wider; an overload whose `else`
   takes `Anything` still goes out `%f`.
2. `viaId` in the test, every target. js replies `re: ['Anything']` there on main: fix it here or
   file it and name it.

### Answered (2026-12-21)

1. `isDynamicTy` reads a function's type by its replies. A clause whose `re` is a union or holds
   `Anything` makes it dynamic; `Anything` in its args doesn't. So an overload whose `else` takes
   `Anything` still goes out `%f`, and `() -> (Anything)` is tagged by the value. erlang and rust
   follow from that alone.
2. js (`genTyBody`): a function slot declared wider than its value takes the value's own tag
   (`_bvFn`'s) where it's read, the declared one otherwise. Before, it always took the declared
   type. `viaId` is in the test and passes on js, erlang, rust and browser.

Probed beside it, `main` (af01473c2) and the branch, js / erlang / rust:

| shape | main | branch |
|---|---|---|
| `return id(&g5)` (`viaId`) | ✕ / ✓ / ✓ | ✓ / ✓ / ✓ |
| `k () -> (Anything) = &g5; return k` | ✕ / ✕ / ✕ | ✓ / ✕ / ✕ |
| `return k: f` through a wider param | ✕ / ✓ / ✓ | ✕ / ✓ / ✓ |
| a class's function passing it back | ✕ / ✓ / ✕ | ✕ / ✓ / ✕ |
| a cell `*(() -> (Anything))` | ✕ / ✕ / ✕ | ✕ / ✕ / ✕ |
| `exact(&g5)`, declared `() -> (Integer)` (control) | ✓ / ✓ / ✓ | ✓ / ✓ / ✓ |

No regression. The four still failing fail on `main` too: filed as
`a-function-value-in-a-slot-declared-wider-goes-out-untagged` (top of To Do).
