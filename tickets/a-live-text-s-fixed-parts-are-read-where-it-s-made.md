---
created: 2026-12-27
after: a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes
---
# Fix: a live text refuses `#{ }`; its fixed parts should be read where it's made

Follow-up of `a-list-of-elements-should-be-a-template-s-children`.

Problem: a text-only element's content is one Text (notes/element-content-by-type-2026-12-27.md);
when it reads a cell with `{{ }}`, the whole text is one live hole, rebuilt each time a `{{ }}` read
changes. A `#{ }` in it is refused, of a local or of a cell:

```brevity
use :style = HTML
c *Text = "teal"
d *Text = "1px"
@f = (t Text) -> <style>a { color: {{ c }}; x: #{t}; y: #{d} }</style>
```

`main` compiles it (each piece its own Text node); the branch refuses it ("a live text reads only
its actor's state"). A regression from `main` until this lands.

Expect: it compiles (decided by the user, 2026-12-27). `#{ }` is not reactive: it never publishes,
so nothing subscribes to it. Its parts are resolved to a string where the element is made (`t` and
`d` read once, in `f`), and the hole follows only its `{{ }}` reads, `c`. A change to `d` doesn't
change the text. How (a closure's captures, `#<:g:@0:7>`, is one route) is the builder's.

Done when: a param, a local and a cell each read with `#{ }` in a live `<style>` and a live
`<textarea>`, run on every target: the text as made, then after a change to the `{{ }}` cell, and
after a change to the `#{ }` cell (unchanged). The refusal and its test go.

## Waits on `a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes`

The live hole is an actor-level function with no params (`@N`, src/extract_passes.js), and the
HTML service `$sub`s its address with no args, so nothing local can reach it. The route: the hole
written as a closure where the element is made, each `#{ }` part first bound to a local it
captures (a cell's read there, once), the element's child that closure's construction
(`#<:f:@0:7>`). The service's subscription to it must then be replayed with that construction's
own captures when a `{{ }}` cell changes: what that ticket builds (in Review, on
`t/a-subscription-and-a-relay-reach-their-subscriber`, not on `main`). This one starts once it
lands.
