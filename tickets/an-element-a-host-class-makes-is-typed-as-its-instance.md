---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/5063158e6481b8d4c354dcdae0937ca1e08c36f5
---
# An element a host's class makes is typed as an instance of it

Follow-up to `an-element-s-address-reply-is-typed-and-a-hole-read-while-waiting-is-tested`
(`5d850497`). There, an element is typed by the return its host's document gives its factory
function (`src/validate.js` markElementTypes), the user's rule (2026-12-01): `use :node = "Scene"`
with `node` declared `re: [':node']` types `<node>…</node>` as `Scene:node`.

The HTML host declares its elements as classes made by `$new` (`src/codegen/browser/dom_documents.js`:
`div`, `p`, …), not functions, so markElementTypes finds no return and an element's reply goes out
untagged:

```brevity
use :div = HTML
@make = () -> <div>hi</div>     // re: ['#<HTML:div:1>'], no ty
```

The user (2026-12-01): they should be typed. Want: an element made by a host's class is typed as
an instance of that class, as its `$new` declares (`HTML:div`), so the function that makes it and
a forward of it reply with that `ty`, on every target. The dom suite's expected outputs gain their
`ty`; check `the-browser`'s own tests (dom, browser) as well.
