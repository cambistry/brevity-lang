---
created: 2026-12-29
---
# Fix: a value that doesn't fit its written type compiles

Problem: each of these compiles, and should be refused.

```brevity
@bind = (xs List[Integer?]) -> { ys List[Integer] = xs; return List.size(ys) }
c *List[Integer] = []
@write! = (xs List[Integer?]) -> { c <- xs }

@first = (xs List[Anything]) -> { x Anything = List.first(xs); return x }
@index = (xs List[Anything]) -> { x Anything = xs[0]; return x }

@composedIf = (c Boolean) -> {
  ints List[Integer] = [1]
  ys = if (c) List.append(ints, "a") else ints    \ ys a composed List[Integer | Text], unwritten
  return ys
}
@composedRead = { x = List.first([1, "a"]); return x }

@reply = (xs List[Integer]) : List[Text] -> xs

nm = () : (t: Text, u: Integer) -> (t: "a")       \ no u
pm = () : (Text, Integer) -> { return "a" }       \ refused, by an internal error's words
```

## Expect

1. **A List's element, its null included, is judged wherever a List is bound or written:** a bind, a
   cell and its write, a named reply, a term's field, as an arg's is ("'List[Integer | null]' is not
   assignable to 'List[Integer]'"). `ys List[Anything] = xs` of a bare `List` too.
2. **A read that can miss on a `List[Anything]` is `Anything?`** (notes/nullable-reads-2026-12-04.md):
   `List.first`, `last`, `at`, `find`, `xs[k]`. Taken into `x Anything?`, by `as Anything` or `??`.
   `nullableElement` (src/type_infer.js) returns `Anything` as it is.
3. **A composed type unwritten at rest is refused wherever it sits** (src/composed_types.js;
   notes/map-and-collection-literals-2026-12-26.md): an `if`'s branch, a `??`, an element read, a
   parenthesized value. Ask what else carries one to a bind or a reply.
   - The refusal names the bind: `f = () -> [1, "a"]` is "'f' replies…", not "A function".
   - The type it says to write spells null `?`, not `| null |`.
   - Kept, settled by the user (2026-12-26): `xs = [1, 2.5]` refused unwritten; a lambda given as an
     arg is at rest. Not here: `x = if (c) 1 else "a"` (`which-values-besides-a-list-compose-a-type`).
4. **A declared `List[T]` or `Map[K, V]` reply is judged as a bind of it is** (`checkDeclaredReturns`,
   src/validate.js, judges only what `canJudgeEnc` takes; src/assignable.js).
5. **A return leaving out a slot of its declared shape is refused,** naming the function and the slot,
   positional and named, on every return path.

Tests: a `front` test of each.

## Merged from

- `a-list-bind-doesn-t-check-its-element-s-nullability`
- `fix-an-element-read-of-a-list-of-anything-should-be-nullable`
- `a-composed-value-through-an-if-or-an-element-read-is-refused-at-rest`
- `a-declared-generic-reply-isn-t-judged-against-what-it-returns`
- `a-declared-shape-with-a-slot-missing-compiles`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
