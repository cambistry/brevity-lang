---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/commit/45ea535e2caa4b8596f8a6bf60a8e2eed0a832a9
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

## Done

On the parent's branch, `t/the-compiler-refuses-what-doesn-t-fit` (8f70553df).

1. **A List's element keeps its null** (src/validate.js `checkValueFits`' `fits`): a List's or a
   Map's element, null included, is judged against the declared one, in a bind, a cell's write, a
   named reply, a Map's value. `canJudgeEnc` takes a List or a Map of what it judges, so
   `checkAnnotationValue` and `checkDeclaredReturns` judge them too. A bare `List` (`*List`, held
   as `List[]`) takes any List (src/assignable.js too). A List written out's null items stay the
   null check's, with its message.
2. **A read that can miss on a `List[Anything]` is `Anything?`** (src/type_infer.js
   `nullableElement`).
3. **A composed type through what gives a value** (src/composed_types.js `composes`): an `if`'s
   branch, a `??`'s side, an element read (`first`, `last`, `at`, a subscript). A function value
   bound in a body names its bind (src/at_rest.js). The type to write spells null `?`
   (`Integer | Text?`, src/type_enc.js `show`'s `nullSuffix`).
4. **A declared `List[T]` or `Map[K, V]` reply** is judged (item 1's `canJudgeEnc`).
5. **A declared shape's slots** (src/declared_returns.js): a path leaving one out, or giving one past
   them, is refused, by its key or its place, on every path. Each slot's value is judged against its
   own (`checkDeclaredReturns`), a named one's too.

Found on the way, fixed here:
- **A declared shape forwarding a spread** (`pm = () : (Text, Integer) -> { return ...two() }`) was
  an internal error on every target ("a reply slot reached … codegen with no tag"): `declare` gave
  the spread the whole shape as its type, so it wasn't bound as a forward. It's left untyped, and
  its value is judged against the shape, slot by slot.
- **A value claimed `as T` in place**, where no bind takes it: an operator's operand
  (`(List.at(ks, 0) as Integer) + j`) and a List function's arg (`ts[List.at(ns, 0) as Integer]`)
  are read as T, by the typer and `checkListMethodArgs`; a built-in's claimed arg is bound first, as
  an arg is (`hoistArgAs`). `ts[List.at(ns, 0) as Integer]` with `ns List[Integer?]` was refused on
  `main`.

Tests: `front/types/list_element_null.front.test.js` (new), `front/types/nullable_reads`,
`front/core_types/composed_lists`, `front/functions/return_types`; runtime on every target,
`functions/forwarded_reply` (a declared reply forwarding a call: by return, as the value, named,
from a guard, a class's function) and `keywords/as_in_writes_keys_and_conditions` (a claimed key
of a nullable read; a built-in's claimed arg in a loop's condition, read each time it's tested).

Rebased on `main` at a2e511fa6: a cell's write through its dot call (`xs.append!(v as Text)`) keeps
its claimed arg in place, a List's as a Map's (src/validate.js hoistArgAs), as `main` has it
(`front/syntax/a_form_alike_everywhere`).

### Probed

`main` (fa0ef06b6) beside the branch, compiled on js, erlang and rust: each line is the same on all
three unless it says otherwise.

| Shape | `main` | branch |
|---|---|---|
| `ys List[Integer] = xs`, `xs List[Integer?]`: a handler, file level, a class's function, a lambda | compiles | refused |
| `c <- xs`, `c *List[Integer]` | compiles | refused |
| named reply `(ys: xs)` declared `(ys: List[Integer])` | compiles | refused |
| positional / named arg, a term's field | refused | refused, the same words |
| `n Map[Text, Integer] = m`, `m Map[Text, Integer?]` | compiles | refused |
| `ys List[Anything] = xs`, `xs List` | compiles | refused |
| `List[Integer?]` into `List[Integer?]`, into a bare `List`; `[1, null]` into `List[Integer?]`; `*List` written a `List` | compiles | compiles |
| `x Anything = List.first(xs)` / `xs[0]` / `List.at` past a guard, `xs List[Anything]` | compiles | refused |
| the same into `Anything?`, `as Anything`, `?? 0`, or an untyped bind | compiles | compiles |
| composed through an `if`, an element read, a `??` | compiles | refused |
| composed `if` as a whole reply, as a named reply's field | compiles | refused |
| a lambda bound in a body replying a composed List | refused, "A function replies…" | refused, "'f' replies…" |
| composed `if` into a written `List[Integer \| Text]` | compiles | compiles |
| `: List[Text]` replying a `List[Integer]`: an arrow, past a guard, a class's function; `: Map[Text, Text]` a `Map[Text, Integer]` | compiles | refused |
| `: List[Integer]` replying one; `: List[Integer?]` replying a `List[Integer]` | compiles | compiles |
| `: (t: Text, u: Integer)` replying `(t: "a")` | compiles | refused, "gives no 'u'" |
| `: (Text, Integer)` replying `"a"`; one path of `: (Text, k: Integer)` replying `"b"` | internal: a slot holds a tuple | refused, naming the slot |
| `: (Text, Integer)` replying three values; `: (t: Text)` replying `(t:, v:)` | compiles | refused |
| `: (Text, Integer)` replying `"a", "b"` | refused: "Cannot render Text as Integer" | refused: "a path returns (Text, Text)" |
| `: (Text, Integer)` replying `...two()`: two declared, two not | internal: no tag, all three | compiles; runs `[1, 2]` on every target |
| the same, `two` replying `(Text, Text)` or `(t: Text)` | internal: no tag | refused |
| `: (Text, Integer)` replying `two()` bare | refused: "several values are placed by '...'" | the same |
| `ts[List.at(ns, 0) as Integer]`, `ns List[Integer?]` | refused: "requires an Integer index" | compiles; runs `'y'` on every target |
| `repeat while List.at(vals, List.at(ks, j) as Integer) != 5` | compiles | compiles; runs `1` on every target |

Not probed: a deferred path (no shape here defers).
