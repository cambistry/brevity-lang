---
created: 2026-12-27
commit: https://github.com/cambistry/brevity-lang/compare/main...t/the-page-s-services-reply-text-unescaped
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

## Done

On `t/the-page-s-services-reply-text-unescaped`, in src/codegen/browser/runtime.js alone (the
page's host; no codegen changed). The rule is notes/wire-text-and-addresses-2026-11-27.md's: a
Text escaped onto the wire, unescaped off it, and its type, never its content, saying it's an
address.

- **Args in, unescaped, in one place:** `argsOf` maps each Text arg by its tag through
  `_bv_text_unesc`. `handleDomNew` and `HTTP`, which unescaped on their own, read it from there;
  the three `$set`s (an element's field, a class list's value, a text node's) read their value
  through it (`setValue`), where they took it raw.
- **Replies out, escaped, in one place:** `hostRe` escapes each Text (`hostWire`). The JS grant's
  reply, which bypassed it, is escaped; an event's `kind`, `key` and `code` too.
- **An address is marked, not sniffed:** the page's own addresses (an element's, a node's, a
  sub-rep's) are `HostAddress`es, replied as their token and tagged `*`; `hostTag` no longer
  reads a string's `#<…>` as an address, so a Text reading `a#<x>` replies as Text.
- Test: `__tests__/browser/service_text.dom.test.js` (the JS grant's code and reply, an element's
  `text_content` written and read, a dataset's value written and read), listed in
  `__tests__/browser/index.md`.

### Probed

The page, in WebKit through the dom harness, `main` beside the branch. Browser only: the change is
the page's host, which no other target runs.

| Shape | main | branch |
|---|---|---|
| `eval("'a\\\\b'.length")` (the code's `\`) | `"4"` | `"3"` |
| `eval` replying `a\\b` (two `\`), `Text.size` | `3`, `a\b` | `4`, `a\\b` |
| `eval` replying `a#<x>`, `Text.size` | `5` | `5` |
| `e.text_content <- "a\\b#<x>"`, the page's text | `a\\b\#<x>` | `a\b#<x>` |
| that, read back by `text_content()`, `Text.size` | `7` (of the escaped text) | `7`, whole |
| `dataset().put!(key: "k", value: "a\\b")`, `data-k` | `a\\b` | `a\b` |
| `<p>a#<x></p>`, `child_nodes()` size | `1` | `1` |

Not probed: an event's `key` of `\` (a real key press); HTTP's URL with a `\` (its path was the
same before, unescaped by hand).
