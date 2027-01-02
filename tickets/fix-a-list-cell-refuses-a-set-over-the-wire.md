---
created: 2027-01-01
branch: t/fix-a-list-cell-refuses-a-set-over-the-wire
---
# Fix: a List cell answers a `$set` over the wire `unhandled`

Problem: on js (`main`, 5f9ac1f59), a `$set` of a `List` cell is refused, where an `Integer` cell's is taken:

```brevity
@names *List[Text] = []
@count *Integer = 0
```

| Message | Today |
|---|---|
| `op: { $set: 3 }, to: ':count', ty: 'Integer'` | `re: '#<:count>', ty: '*Integer'` |
| `op: { $set: ['alpha', 'beta'] }, to: ':names', ty: ['%t', 'List', ['Text', 'Text']]` | `ex: { $set: 'unhandled' }` |

The List's tag is a lone tag, so its args are the one value, as the Integer's are (notes/wire-op-call-object-2026-12-15.md). No test sets a List cell over the wire. The other targets are unchecked.

Expect: a List cell takes a `$set` as any cell does, and replays it to its subscribers (a List of one as its element, tagged `['%t', 'List', T]`), on every target, with a test. Found by `the-reader-takes-an-unreduced-inner-ty`, whose subscription test writes its List cell from a function for this reason.

## Blocked

A question for the user (2027-01-01): **which public cells take a write from outside?**

The parser gives a public cell a setter (`set@<name>`, answering `$set`) only when its type is one of `Integer`, `Text`, `Boolean`, `List` (bare) or `Decimal`, or refers to its own class (`publicCellAccessors`, `src/parser.js`). Its comment gives the reason: a value cell, or an actor-reference one, "has no compound-value invariants to break". Every other public cell is read-only from outside, and its document says so: `:names`, `:f`, `:m`, `:b`, `:a`, `:o` offer `$get` alone, `:n` offers `$get` and `$set`, for

```brevity
@names *List[Text] = []
@f *Float = 1.5
@m *Map[Text, Integer] = {}
@b *Blob = "x"
@a *Anything = 1
@o *Integer? = null
@n *Integer = 0
```

So the `unhandled` isn't a broken path: the cell has no setter, as its document says. `notes/at-sigil-internal-and-quoted-names-2026-11-12.md` names the case ("a public cell with no setter: one whose type has no synthesized setter (`@names *List of Texts = []`)"). No later note says which cells should have one.

Options:
1. **Every public `*` cell takes `$set`** (leaning): `*` means a cell, and a cell can be written. The set of types goes, and `Float`, `Blob`, a parameterized `List`, a `Map`, a term, an optional and `Anything` get a setter with the cell's type as its param. Bare `List` is in the set already, so a List was meant to be writable.
2. **Only value types take one:** the set widens to every by-value type (`Float`, `Blob`, a parameterized `List` and `Map`, a term, an optional), not `Anything` or an actor type.
3. **Today's set stays:** the ticket becomes a test that a `$set` to such a cell is refused, and the note records why.

Found by `the-reader-takes-an-unreduced-inner-ty`, whose subscription test writes its List cell from a function.
