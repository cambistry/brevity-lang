---
created: 2026-12-12
branch: t/the-reader-takes-an-unreduced-inner-ty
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

## Done (2026-12-31)

On `t/the-targets-agree` (a04acaacb), the two `WIP:` commits of `t/the-reader-takes-an-unreduced-inner-ty`
brought over, finished, and folded into one. That branch can go once this lands.

- **Every reader walks the tag:** js (`_bv_inner_unreduced`, in `_bv_malformed` and in the pending reply's
  check, which looked at the top only), so the browser and the wire host, which read through it; erlang
  (`bv_inner_unreduced_`, in `bv_bad_args_` and `bv_bad_wire_`); rust (`bv_inner_unreduced`, in `bv_bad_args`
  and `bv_bracketed_one`, every reply site's). A List tag's element, a tuple's entry and a named slot's, an
  op's and a reply's. A `%f` form's lists aren't read, nor a Tuple held as one.
- **`children` a List** (the Decision): `listTag` in `src/codegen/dom_new_ty.js`. A text-only element's
  (`style`, `textarea`; notes/element-content-by-type-2026-12-27.md, after this ticket was set aside) stays
  one Text, its slot's type. Node slots (`__tests__/xml/node_slots.test.js`, also newer) move to the
  decided form.
- **The browser host** read a List child of `children` (a node slot of a run-time List, `t.bv`'s
  `<p>{ inline(…) }</p>`) as the runtime's cons cell, drawn `[object Object]`: `listsOf` turns each element
  that's a List into an array by its tag (`arraysOf`).
- **The js writer** tagged a List with the type's one-entry form (`['%t', 'List', [T]]`) wherever every
  element's own tag was the element type, and an empty List (js's `null`) so too; an inside read of a
  cell (`_own.tag()`, `_cell.tag()`) sent the cell's type as is. The new check refused the program's own
  replies (`self/peer_list`). `_bv_own_tags` gives the value's own tags, by position, an empty List's none,
  and both reads go through it.
- **The ticket's rows, in today's wire form:** `__tests__/core_types/unreduced_inner_tag.test.js`, a
  request's List element, tuple entry and named slot, and a reply's List element and tuple entry, on js,
  erlang, rust and browser; the wire host's in `__tests__/wire/http/http.test.js`.

### Probed

| What | Result |
|---|---|
| `op: { count: 7 }`, `ty: ['%t', 'List', 'Integer']` / `['%t', 'List', ['Integer']]` / `['Integer']` | `re: 1` / `bad_op` / `bad_op`, every target |
| `op: { two: [1, 7] }`, `ty: ['Integer', ['%t', 'List', ['Integer']]]`; `{ named: { xs: 7 } }`, `ty: { xs: ['%t', 'List', ['Integer']] }` | `bad_op`, every target |
| reply `re: 7, ty: ['%t', 'List', ['Integer']]` | the waiting call fails, every target (js read it as an Integer before) |
| erlang and rust without their reader change | the new test's 6 cases fail |
| `t.bv`'s `$new` for a paragraph, before the host fix | `children: [{ head: 'one two', tail: [] }]` read, `<p>[object Object]</p>` drawn |
| front, js, erlang + rust, dom | 6026; 5137; 10274; 788 |

### Resumed (2027-01-01): the board's two failures

- **`tickets.test.js`** sent its own message in the one-entry form: it takes the reduced one, `'b'`
  tagged `['%t', 'List', 'Text']`.
- **`sync.test.js`, the missing `✓`:** not the wire host (its `Dir`/`Command` replies go through
  `_bv_reply_of` and were reduced already). A cell's write tells its subscribers its value in js's
  `genCellNotify`, which posted `re: _bv_out(value)` with `_bv_own_tags`'s tag. This branch reduces a List
  of one's tag to `['%t', 'List', 'Text']`, but the value stayed `["beta"]`, so a subscriber read a List
  holding a List. `Sync.current`, pushed to the view with one slug, never held the slug. The notify
  goes through `_bv_reply_of`, as the getter's reply does, so value and tag are reduced together.
  erlang and rust already sent `re: "beta"`.
- **Test:** `__tests__/keywords/subscribe.test.js`, a `List[Text]` cell written by a function, replayed
  to its subscriber: none, one (`re: 'beta'`), two. It fails on js without the fix and passes on js,
  erlang, rust and browser.
- **Found, filed:** `fix-a-list-cell-refuses-a-set-over-the-wire`. A `$set` of a List cell is `unhandled`
  on `main`, so the test writes its cell from a function.

| What | Result |
|---|---|
| two actors, `@current *List[Text]` set to one slug, the other subscribed (`contains("beta")`) | before: `re: ["beta"], ty: ['%t', 'List', 'Text']` pushed, `false`, `as Text: got List`; after: `re: "beta"`, `true`; erlang and rust `true` both ways |
| the board project | 360 of 360 (was 356) |
| js project | 5138 |

## Paused (2026-12-31)

Set aside at the user's word, to work `optimize-and-or-inline-local-self-call-messages`. The work is
07d97b9b9 on `t/the-targets-agree`. Readying it failed on the board only (356 of 360 passed):

- `kanban/bv/__tests__/tickets.test.js`, "a field written…": its own message carries the one-entry
  form, `op: [["kappa", ["b"]], "set_children!"], ty: ["Text", ["%t", "List", ["Text"]]]`, now rightly
  refused. It wants today's form: `"b"`, tagged `["%t", "List", "Text"]`.
- `kanban/bv/__tests__/sync.test.js`: a card in Review whose branch holds origin's main shows `- `, not
  `✓ ` (`checked`, kanban/bv/__main__.bv:258; its data from kanban/bv/model/sync.bv), so two tests fail
  and a third (`t/alpha` already exists) follows from them. Reverting any one of classes.js, wire.js's
  `_bv_own_tags`, the inner checks or dom_new_ty.js alone doesn't mend it; reverting all of `src` does.
  Suspect: a List-of-Text reply from the wire host (`genericOf('List', ['Text'])`, wire/command.mjs:13,
  wire/dir.mjs:29), in the one-entry form the reader now refuses.
