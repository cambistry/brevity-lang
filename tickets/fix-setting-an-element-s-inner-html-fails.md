---
created: 2026-12-27
---
# Fix: setting an element's `inner_html` fails, in a function and at file level

Found writing the board's page in Brevity (2026-12-27), to render a ticket's markdown.

Problem: `HTML::ParentElement` declares `:inner_html` and `:text_content` with a `$set`
(src/codegen/browser/dom_documents.js), and neither form of setting it works:

```brevity
use document
use :div = HTML
list = <div id="list"></div>
body = document.body()
body.append!(list)
render! = () -> { list.inner_html <- "<b>hi</b>" }
render!()
```

fails the page's boot with `{~render!: error}`. The same set at file level
(`list.inner_html <- "<b>hi</b>"`) generates JS that doesn't parse:
`SyntaxError: Cannot reference undeclared private names: "#undefined"`.

Expected: both set the element's `innerHTML`; `text_content` likewise. Dom tests
(`__tests__/html/`) for each, at file level and in a function.
