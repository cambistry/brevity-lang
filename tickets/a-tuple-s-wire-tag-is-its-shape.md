---
created: 2026-12-06
---
# A Tuple's wire tag is its shape, never its name

Split from `rename-brevity-object-to-tuple` (the user, 2026-12-06): the wire should be completely
expressible in JSON, so a Tuple's tag is its shape, its entries' tags with a map for the named
part (`[1, 2, {k: 3}]` with `['Integer', 'Integer', {k: 'Integer'}]`), never `'Tuple'` (nor
`'Object'`).

Where the name still goes out: a slot whose static type is Tuple and whose value isn't a plain
name: a Tuple cell's read (`__tests__/cam_test/get.test.js`, `ty: ['Tuple']`), a reply field
(`object_names.test.js`, `z: 'Tuple'`), an arg that is an expression (`f(g())`). Tags are built
apart from values at the call site, so an expression can't be read twice for its tag.

Leaning: carry the shape with the value to the wire edge, as live text's holes are (js
`_BvHole`, erlang `{bv_hole, …}` in `json_encode`, rust `{"%hole"}` in main's writer thread): a
Tuple slot's value goes as its splat with its shape beside it, and where the message goes out (on
the wire and in process) the shape takes the slot's tag. Then `'Tuple'` is never a tag; a
receiver's `Tuple` param takes any shape (it does). Tests: those named above expect shapes, and
the inputs that send `'Tuple'` (`object_names.test.js`, `html/element.dom.test.js`) send shapes.

## Blocked

Waits on `rename-brevity-object-to-tuple` (in Review) landing: this works on its names
(`'Tuple'` tags, `Tuple` in tests). Nothing done yet. Once it lands: a worktree from `main`, and
the work above.
