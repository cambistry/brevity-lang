# How each target holds a value that says what it is — 2026-12-15

Builds on `typed-tree-target-values-2026-12-15.md` (the findings) and decision 7 of
`typed-tree-2026-12-09.md`, and decision 8: one conversion each way, where a message crosses.

## The rule

Every slot is typed (`every-name-is-typed-2026-12-08.md`), so codegen knows what a value is
wherever its type says. Only a slot of `Anything` or a union leaves it to the value. There, and in
whatever the value goes on to, the value must be told apart from the kinds it shares a
representation with. A value's tag in such a slot is read off the value, never off its wire form.

## Per target

| Kind | js | erlang | rust |
|---|---|---|---|
| a List | its cells, marked (`Symbol.for('bv.cell')`): a Tuple named `head` and `tail` is no List | a list | an array |
| a Blob | a `Uint8Array`, everywhere | `{bv_dyn, B, <<"Blob">>}`, everywhere | in a dynamic slot, `{"%dyn": b, "%dt": "Blob"}` |
| an actor held by its address | a `BvAddr` (its address and tag), everywhere; one under us (`#<:…>`, `#<..…>`) is ours, as itself | `{bv_dyn, A, T}`, everywhere; one under us is ours, as itself | in a dynamic slot, `{"%dyn": a, "%dt": t}` |
| one of the actor's own functions as a value | the function, its address and signature beside it (`Symbol.for('bv.fn')`) | `{bv_dyn, A, ['%f', …]}`, everywhere | `{"%dyn": a, "%dt": ['%f', …]}` |

- **Where a value is wrapped:** arriving over the wire, by its tag on the message; made in the
  process (a Blob method's result, `as`); passed by an own call, by the arg's type, where the
  param is `Anything` or a union.
- **An own call's args are tagged by their types,** where the call is made: a slot of a union or
  `Anything` by its value there. Never by what the values look like.
- **Where it's unwrapped:** wherever a type says what the value is (`as`, a send's address,
  equality), and on the wire, where it is its value.
- A wrapper is never taken for the named part of an in-process call's args.
- `null` is no List on any target: the empty List is `[]` (`opre-list-tags-2026-12-10.md`).
- **A reply's tags:** a reply's value is held, its tags are read off it, and only then is it put in
  its wire form.
- **What a value is, by its tag:** a value whose tag names no type (`*`, a class's tag) and isn't
  Text, a Blob or a scalar is an actor's address. A tag spelled under its sender (`:Note` from
  `./svc`) names the sender's type. Never by what the value looks like.

## Crossing (decision 8)

- **Out:** one conversion where a message leaves the process (js `_bv_out`, erlang `bv_out_`): each
  value to its wire form by what it is. Inside, every message carries values as held, and its
  args and reply their tags (`byTy`, `{bv_arg, Args, Ty}`); untagged values are refused
  (`BvObject.pack`, `bv_object_pack`), only nothing passing untagged.
- **In:** one conversion where a message arrives (js `receive` and a reply's arrival, erlang
  `bv_unwire_payload` and `bv_read_re_`): each value from its wire form by its tag, a term's fields
  each by their declared types. A test message's args come in the same way. A reply tagged with a
  type the program doesn't know comes in as the type its call expects.
- **Nothing inside reads a wire form.** `as` takes a term as its map (object), never a list; the
  term readers that follow the decided wire form (`opre-one-slot-tuple-2026-12-09.md`: a type of
  one positional field travels as that field's value, `[]` stays `[[]]`, the named part last) run
  only in the conversion in.

## A tuple on erlang (the user, 2026-12-16)

- **Held, never flattened.** In the process a tuple is always its pair, `{Pos, Named}`: replied, passed
  as an arg, forwarded, spread. It becomes its entries (its wire form) only where a message leaves
  the process (`bv_out_`). A pair is told apart from a List (a list), a term (a map with
  `__type`) and nothing (`[]`) by what it is, so no reader reads a value's shape.
- **Its named part is a sorted keyword list,** `[{Name, Value}]` by name, not a map. Names stay
  unique and unordered, their canonical order sorted (`object-model-2026-12-02.md`); the wire is
  unchanged. A map is then only ever a term's fields, never a tuple's names.

## Open

- On rust, a Blob and an actor held remotely are values of their own only in a dynamic slot.
