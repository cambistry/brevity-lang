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

**Inbound too** (found by `the-brevity-board-polls-the-branch-and-keeps-a-local-copy`,
2026-12-28): the JS grant evaluates its code arg still escaped (src/codegen/browser/runtime.js,
the `JS` address, `extractSingle(argsOf(…))` with no `_bv_text_unesc`). A `\` in the code
arrives doubled, so a JS string literal's `\'` ends the string:

```brevity
use :eval = JS
t Text = eval("'it\\'s'.length")      \ the code is 'it\'s'.length: eval fails, `{ eval: error }`
```

The board hands the GitHub API's JSON to the grant to parse, as a JS string literal, and every
read fails. Each service of the page reads its Text args unescaped, as `HTTP` and `Storage` do.

Done when: the page's services reply each Text escaped and read each Text arg unescaped, as wire's
do, in one place (`hostRe`, `argsOf` and what bypasses them), and a dom test reads `a\#<x>` and
`a\\b` back whole through the JS grant (its code and its reply) and an element's `text_content`.
