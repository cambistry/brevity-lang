---
created: 2026-12-12
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-reader-takes-an-unreduced-inner-ty
---
# Fix: the reader takes an unreduced `[T]` inside a `ty`

Problem: `notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md` says "`ty` collapses everywhere,
`op` included: … `[T]` reduces to `T` at every level." The reader refuses an outer `[T]` but not an
inner one. On `main` (c8dc1d7a), `_bv_malformed` (src/codegen/javascript/runtime/wire.js:411):

| Message | Today | Expect |
|---|---|---|
| `op: [[7], "f"], ty: ["%t", "List", "Integer"]` | ok | ok |
| `op: [[7], "f"], ty: ["%t", "List", ["Integer"]]` | ok | malformed |
| `op: [[5], "f"], ty: ["Integer"]` | malformed | malformed |

Found reviewing `the-reply-shape-matrix-builds-through-each-target-s-compiler`, whose load check
leans on this reader (its step 6).

Expect: an unreduced `[T]` anywhere in a `ty` (a List tag's element, a named slot's, a nested
tuple's), in `op` and in `re`, refused as malformed on every target's reader (js and browser,
erlang, rust, the opre host); a test on each. Not checked yet: the `re` side, and the other targets'
readers.

## Blocked

Waited on a question for the user (2026-12-20; answered under Decision below): **does an element's
`$new` `children` come under the every-level rule?**

On `t/the-reader-takes-an-unreduced-inner-ty` (WIP, js only so far): `_bv_inner_unreduced`
(src/codegen/javascript/runtime/wire.js, embedded by preambles.js; opre/host.mjs reads through it)
refuses a `[T]` below a `ty`'s top, `T` a type of its own (a name, `null`, a `%` form): a List tag's
element, a union's member, a tuple's entry, a named slot's. A `%f` form's lists aren't read (its
`args` are params, any number), nor a one-entry list of a names-only shape (a Tuple held as one
value, `[{ m: "Integer" }]`, opre-list-tags-2026-12-10.md "Decided in building it"). The table's
three rows read as expected.

The js project is red on one file, `__tests__/xml/class_reactive_hole.test.js` (5 tests): an
element's `$new` tags its `children` one tag per child, so one child is `ty: { children: ['Text'] }`
and one reactive hole `{ children: [['%f', …]] }`, an unreduced `[T]` under a named slot. Where an
instance's message is relayed through the file, the reader refuses it (`ex: { 'build.': 'error' }`).
Today's fixtures (and `children: ['[', '#<…@0>', ']']`, `['Text', ['%f', …], 'Text']` for several)
expect that form.

Options:
1. **`children` comes under the rule** (leaning): it's a List, a value like any other: one child
   travels as itself, tagged by its own tag; several are a List, tagged `['%t', 'List', [tags…]]`.
   The element writers (js, erlang, rust), the browser host's reader and the DOM/xml fixtures change.
2. **`children` is the element's content as given, a tuple of its own,** one tag per entry, outside
   the List rule; the readers leave the `$new` op's `children` unreduced. A carve-out the note
   doesn't name.

Next, either way: the erlang reader (`bv_bad_wire_`, `bv_bad_arg_ty_`, src/codegen/erlang/
preambles.js) and rust's (`bv_bad_arg_ty`, `bv_bracketed_one`, src/codegen/rust/types.js) take
the same walk; a test per reader of the three rows, the `re` side too.

## Decision

2026-12-22, with the user: **option 1.** An element's `$new` `children` is a List, and travels as
one (notes/opre-list-tags-2026-12-10.md), as live text already does: no carve-out in the readers.

```
one child         children: 'hi'                          ty: { children: ['%t', 'List', 'Text'] }
a reactive hole   children: '#<:~Box:1:make:@0>'          ty: { children: ['%t', 'List', ['%f', { re: ['Text'], writes: false }]] }
several           children: ['[', '#<:~Shown:1:@0>', ']'] ty: { children: ['%t', 'List', ['Text', ['%f', …], 'Text']] }
none              children: []                            ty: { children: ['%t', 'List'] }
```

The element writers (js, erlang, rust), the browser host's reader and the DOM/xml fixtures change
to it; then the erlang and rust readers take the same walk, with a test per reader of the three
rows, the `re` side too.

## Blocked

Paused 2026-12-22: set aside for `a-card-marks-a-ticket-with-a-branch-or-worktree` at the user's
word. Done on `t/the-reader-takes-an-unreduced-inner-ty` (two `WIP:` commits): the js reader
(`_bv_inner_unreduced`); `children` and an attr's live parts tagged as a List
(`listTag`, src/codegen/dom_new_ty.js, shared by every target's writer); the xml and live-text
fixtures to the decided form. Green: the js project (10004); the element tests on erlang and
rust. Red: the dom project, the browser host's reader of `children` (closure_child,
reactive_element, onclick, style, attributes, xml_text_interpolation: 32 tests). Next: the
browser host's `$new` reader takes a lone child and a List tag; then the erlang and rust readers'
walk, and a test per reader of the three rows, `re` too.
