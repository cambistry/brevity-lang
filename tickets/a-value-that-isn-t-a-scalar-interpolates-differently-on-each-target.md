---
created: 2026-12-17
---
# Fix: a value that isn't a scalar interpolates differently on each target

From `decide-a-blob-s-wire-form`'s review (2026-12-17). That ticket made a Blob in `"#{…}"` a
compile error (the user: bytes become Text only by a conversion written;
`notes/blob-wire-form-2026-12-15.md`).

Problem: the check compares a part's type to `Blob` exactly, and values that aren't scalars render
as each runtime prints them.

| `"#{…}"` of | js | erlang | rust |
|---|---|---|---|
| `b Blob \| null`, `b Text \| Blob` (a Blob in it) | `104,105` | `{bv_dyn,<<"hi">>,<<"Blob">>}` | `"aGk="` (quoted) |
| a Blob through an `Anything` param | same | same | same |
| a `List[Blob]` | `[object Object]` | `[{bv_dyn,…},…]` | `["aGk=","AQ=="]` |
| a term with a Blob field | `[object Object]` | `#{<<"__type">> => …}` | `{"__type":":Pkt",…}` |
| `List[Integer]` `[1, 2]` (on `main` too) | `[object Object]` | `[1,2]` | `[1,2]` |
| `term P(x: Integer, y: Integer)` (on `main` too) | `[object Object]` | `#{<<"__type">> => <<":P">>,…}` | `{"__type":":P",…}` |

## Expect

- **A type with Blob among its members** (`Blob | null`, `Text | Blob`) is the same compile error
  as `Blob` (the user's ruling covers any Blob-typed value).
- **The error names what it found:** for `"#{p.data}"` it says `p.data as Text`, not today's
  `b as Text`.
- **A List, a term, or a value through `Anything` in `"#{…}"`:** not decided. The user decides
  whether each is a compile error or has a rendering (one, on every target). An `Anything` holding a
  Blob at run time then follows that decision.
- Tests on every target for each.

## Folded in: `js-a-list-in-interpolation-is-object-object` (2026-12-29)

The same fault for a List. Kept from it:

- `"#{[1, 2]}"`, a literal, is `[object Object]` on js as a `List[Integer]` param is.
- A `List[Integer | Float]` of `1, 4e0`: erlang `"[1,4.0]"`, rust `"[1,4e+0]"`, neither its elements'
  own Text (`1`, `4.0e+0`).
- If a List has a rendering, decide whether it is each element's own Text.
