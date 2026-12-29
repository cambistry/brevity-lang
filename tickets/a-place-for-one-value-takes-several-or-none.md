---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-place-for-one-value-takes-several-or-none
---
# Fix: a place for one value takes several, or none

Problem: each of these compiles, and should be refused.

```brevity
@spread = (xs List[Integer]) -> { return ...xs }    \ js, erlang: an error as it runs; rust: re: [1, 2]
@tuple = { x Anything = (1, 2); return v: x }       \ js drops the 2; erlang, rust: an error as it runs
f = (c Boolean) -> { if (c) { return 5 } }
@element = (c Boolean) -> { return [f(c)] }         \ given false, an error as it runs
```

## Expect

1. **A lone List spread as a reply is refused as `return 1, ...xs` is:** "'...xs' spreads a List, whose
   length is known only as it runs: a tuple spreads". It's the last caller of erlang's `erlSlotTag`
   (src/codegen/erlang/statements.js `genTyBody`), which goes with it.
2. **A tuple of several values written out into a bind of one is refused as a call's is** ("… replies
   2 values, and a bind takes one. Take them apart: 'a, b = …'"), by the value's count, one message
   for both. `...t = (1, 2)` still takes it whole.
3. **A call that may reply `()` is refused wherever a value is needed,** a List's element included, as
   `x = f(c)` is. As a call's arg it is refused already, but for "several values": say it may reply
   none.

Tests: a `front` test of each.

## Merged from

- `a-reply-s-lone-list-spread-compiles-and-the-targets-disagree`
- `a-tuple-written-out-of-several-values-bound-to-a-bind-of-one-is-refused`
- `a-call-that-may-reply-empty-is-refused-as-a-list-s-element`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).

## Done

On the parent's branch, `t/the-compiler-refuses-what-doesn-t-fit` (140c14cd3).

1. **A lone spread of a name holding a List** (`return ...xs`, `{ ...xs }`, `-> ...xs`, a List
   cell's) is refused as `return 1, ...xs` is (src/as_check.js). A Map's too, by the same reason: "'...m'
   spreads a Map, whose keys are known only as it runs". A call's lone spread (`return ...mk()`)
   is a forward of its reply, whatever it is (notes/several-values-take-the-spread-2026-12-28.md),
   and stands. Erlang's `genTyBody` tagged a spread of a non-tuple by `erlSlotTag`: only a List or a
   Map reached it, so it's an internal error there now, and `erlSlotTag` is gone.
2. **A tuple written for a bind of one value** is refused typed as untyped, where the type would
   take it (`x Anything = (1, 2)`, a cell's `c *Anything = …`, a named one made and abandoned). A
   typed bind of a call's several (`x Anything = two()`) too. Default taken for "one message for
   both": a tuple written and a call's reply say it alike, by their count, with the line and how to
   hold them: "The tuple written for 'x' is 2 values, and a bind takes one (line 3). Take them apart:
   'a, b = …', or hold them: '...x = …'", and "'two()' replies 2 values, and a bind takes one (line
   4). …". A bind of another type keeps its own words ("Cannot bind 'x Integer' to a value that is
   (Integer, Integer)"); a typed bind of a call keeps `refuseSeveral`'s ("… and this takes one
   value"), as every other place of one value says it.
3. **A call that may reply none** is refused wherever one value is wanted: a List's element ("'f()'
   may reply no value, and a List's element is one value"), a Map's key and value, a cell's write,
   an interpolation's part. A call's arg, a typed bind, a tuple's slot and a named field say "'f()'
   may reply no value, and this takes one value (line 4)", where they said "replies 1 or 0 values"
   (an arg: "gives several values").

Filed: `a-call-s-list-spread-beside-a-value-is-refused-by-a-hidden-name` (Inbox): `return 1,
...mk()` is refused as "'...__spread1' spreads a List", `main` too.

Tests: `front/core_types/one_value_places.front.test.js` (new); the wording in
`front/core_types/tuple_held`, `front/functions/forwarded_reply`, `front/types/type_coercion`,
`front/types/reply_shapes.js`.

### Probed

`main` (fa0ef06b6) beside the branch, compiled on js, erlang and rust: each line the same on all
three. Nothing went from refused to compiling, so nothing new needed running.

| Shape | `main` | branch |
|---|---|---|
| `return ...xs` / `{ ...xs }` / `-> ...xs`, `xs List[Integer]`; a List cell's; in a class's function; in a lambda | compiles | refused |
| `return 1, ...xs` | refused | refused, the same |
| `return ...m`, `m Map[Text, Integer]` | compiles (erlang reached `erlSlotTag`) | refused |
| `return ...mk()`, `mk` replying a List; `...t` of a held tuple; `...n` of an Integer; `...p` of a term; `...u` of `Integer \| Text`; `return ...two()` | compiles | compiles |
| `x Anything = (1, 2)`: a body, file level; `c *Anything = (1, 2)` | compiles | refused, by its count |
| `x Anything = (a: 1)` | compiles | refused: made and abandoned |
| `x Anything = two()` | compiles | refused: "replies 2 values, and this takes one value" |
| `x = (1, 2)`; `x = two()`; a class body's `x = (1, 2)` | refused | refused, in the one message |
| `x Integer = (1, 2)`, `x Anything? = (1, 2)` | refused: "Cannot bind …" | the same |
| `x Anything = (1)`, `x Anything = (&f, &g)`, `...t = (1, 2)` | compiles | compiles |
| `[f(c)]`, `f` replying 5 or none: a body, a lambda, past a guard | compiles | refused |
| `n <- f(c)`; `"#{f(c)}"`; `{ "a" => f(c) }` | compiles | refused |
| `g(f(c))`, `g(n: f(c))`; `x Integer = f(c)`; `return 1, f(c)`; `return v: f(c)` | refused | refused: "may reply no value" |
| `x = f(c)`; `if (f(c)) …`; `f(c) + 1` | refused | the same |
| `@e = (c Boolean) -> f(c)`; `[g(c)]`, `g` replying one value on each path | compiles | compiles |

Not probed: a deferred path (none of these defers).
