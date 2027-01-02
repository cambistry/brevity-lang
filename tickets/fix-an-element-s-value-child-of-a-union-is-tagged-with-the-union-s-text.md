---
created: 2027-01-01
after: fix-a-text-or-element-reply-in-a-child-slot-hangs-the-page
---
# Fix: an element's value child of a union is tagged with the union's text

Found working `fix-a-text-or-element-reply-in-a-child-slot-hangs-the-page` (2027-01-01).

Problem: a node slot's value of a union type goes in its element's `$new` tagged with the union written out, the display text, not a tag:

```brevity
use document
use :Element, :a, :span, :div = HTML
f = (v Text) : Text | Element -> if (Text.starts_with(v, "h")) <a href="#{v}">#{v}</a> else v
document.body().append!(<div id="done"><span>{ f("hi") }</span></div>)
```

The span's `$new` is `ty: { children: ['Text | Element'] }` (js, browser). The tree has the value's type right (`['%or', 'Text', 'HTML:Element']`). Each codegen tags it: `src/codegen/dom_new_ty.js` calls a `tagOf` each target passes (js: `typeTag(ctx, knownTy(t))`), and `typeTag` renders a union as its text. A value's tag is its own type, never a union (notes/wire-list-tags-2026-12-10.md), and a slot's tag is decided once, in the front end (notes/codegen-decides-nothing-2026-12-22.md).

Expect: an element's value child carries a `slotTag` (src/slot_tags.js) as a reply's slot does. A union's is read off the value as it runs (`{ kind: 'value', members }`), so the `$new` above is tagged `'HTML:a'`, and with `f("xi")`, `'Text'`. Each codegen emits the tag, on js, erlang and rust alike.
