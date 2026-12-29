---
created: 2026-12-26
---
# Fix: an element constructed in an `append!`'s arg fails the page's boot

Found probing `map-type-package`; on main too.

Problem: a page script whose `append!` takes an element built in its arg fails to boot:

```brevity
use document
use HTML::div
body = document.body()
body.append!(div(id: "a"))
```

`brevity.js bootstrap failed: {append!: op_one_bracketed}`. Bound first, it works:
`d = div(id: "a")` then `body.append!(d)` gives `<div id="a"></div>`. The XML form
(`body.append!(<div class="card">hello</div>)`, `__tests__/html/attributes.dom.test.js`) works.

Expect: the call form appends as the bound one does, with a dom test beside the XML form's.

## Closed (2026-12-29)

Merged into `in-the-page-a-call-isn-t-its-value`.
