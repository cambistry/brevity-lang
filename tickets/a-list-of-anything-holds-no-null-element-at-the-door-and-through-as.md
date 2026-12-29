---
created: 2026-12-26
---
# Fix: a `List[Anything]` should hold no null element, at the door and through `as`, on every target alike

Follow-up of `anything-excludes-null-and-anything-admits-it` (its review, 2026-12-26).
notes/map-and-collection-literals-2026-12-26.md: `Anything` excludes null; a bare `List` is
`List[Anything?]`.

Problem: run on that branch, given `[1, null]` tagged `['%t', 'List', ['Integer', 'null']]`:

```brevity
@anyParam = (xs List[Anything]) -> List.size(xs)
@asAny = (xs List) -->
  ys List[Anything] = xs as List[Anything]
  return v: List.size(ys)
end @asAny
```

| Shape | js | erlang | rust |
|---|---|---|---|
| `anyParam` | `re: 2` | `ex: unhandled` | `re: 2` |
| `asAny` | `re: { v: 2 }` | `re: { v: 2 }` | `re: { v: 2 }` |

Every `2` is wrong; erlang's `unhandled` is right. Erlang's tag matcher matches each element against
`Anything`, and refuses the null; js and rust skip a List of any element at the door (rust's
handlers filter every `ofAnything` type out of the checked params). `as List[Anything]`'s descriptor
gives no element check (`asDescriptor`, `l: null` for `ofAnything`), so the null passes on all
three.

Expect:
- A `List[Anything]` param refuses a List holding null as it arrives, on every target; a bare
  `List` (`List[Anything?]`) takes it.
- `xs as List[Anything]` fails on a null element as it runs, on every target.
- The element check decided once, in the front end (notes/codegen-decides-nothing-2026-12-22.md):
  the descriptor or the param's type the runtimes are sent says it, and no matcher decides it
  alone.
- Runtime tests on js, erlang and rust; a `front` test of the descriptor.

## Closed (2026-12-29)

Merged into `a-dynamic-value-is-read-by-its-slot-s-type`.
