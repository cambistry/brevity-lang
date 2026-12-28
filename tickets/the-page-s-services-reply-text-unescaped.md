---
created: 2026-12-27
---
# The page's services reply Text unescaped

Found reviewing `the-browser-serves-http-as-a-host-service` (2026-12-27). A Text on the wire is
escaped (`\` and `#<`, src/codegen/javascript/runtime/wire.js `_bv_text_esc`), and an actor reads
a Text reply as escaped. The page's host services reply theirs raw (src/codegen/browser/runtime.js
`hostRe`, the `JS` address), so a Text holding a `\` arrives changed:

```brevity
use document
use :eval = JS
use :p = HTML
t Text = eval("String.fromCharCode(97,92,35,60,120,62)")   \ a\#<x>, 6 characters
document.body().append!(<p>#{t}|#{Text.size(t)}</p>)        \ shows a#<x>|5
```

On `main` alike. Likely every Text the page's services reply: an element's `text_content`,
`inner_html` and the other text reads, `document`'s, the JS grant's. Wire's services escape theirs
(`wireText`, wire/file.mjs).

Done when: the page's services reply each Text escaped, as wire's do, in one place (`hostRe` and
what bypasses it), and a dom test reads `a\#<x>` and `a\\b` back whole through the JS grant and an
element's `text_content`.
