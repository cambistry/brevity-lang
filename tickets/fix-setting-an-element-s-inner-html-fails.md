---
created: 2026-12-27
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-setting-an-element-s-inner-html-fails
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

## Done

Three faults, each on js (the browser's target) only:

- **File level:** `genOneInitLineCore` (src/codegen/javascript/classes.js) had no case for an
  `ActorFieldSet`, and took it for a cell write with no name (`this.#undefined = …`). It goes
  through `genActorFieldSet`, as a function's does. This was every `obj.field <- v` at file
  level, a child class instance's cell too (`b.n <- 5`: `Private field '#undefined'`); erlang
  and rust had it right.
- **An actor held by its address:** `genActorFieldSet` (src/codegen/javascript/statements.js)
  sent to the target's `_receive`, a child's handle; an element is held by its address. When
  the target holds no handle, the `$set.` goes to its field's address, `<addr>:inner_html`, as a
  dependency's field set does; `<--` waits on `$set`. Its tag is the value's: a literal's, a
  name's, else the value's type on the tree (`heldTy`), so an interpolated `"<i>#{t}</i>"` is
  tagged `Text`.
- **The DOM's setter** (src/codegen/browser/runtime.js) took only `$set`; a write is one-way,
  `$set.` (notes/writes-are-one-way-2026-12-07.md). It takes both, replying only to `$set`.

Whether the target holds a handle is read at run time, as `#childSend` reads it; no new copy of a
shared rule. Tests: `__tests__/html/element.dom.test.js` "setting a field (`el.f <- v`)": file
level, and a handler setting `inner_html` and `text_content`; `__tests__/operators/set.test.js`
"set on a child actor the file holds, at file level", on every target.

### Probed

WebKit for the DOM shapes (a page compiled in the browser); the node runners for the child's.

| Shape | `main` | branch |
|---|---|---|
| `a.inner_html <- "<b>file</b>"` at file level | JS doesn't parse: `#undefined` | set |
| `b.inner_html <- "<i>#{t}</i>"` in a function | `{~fill!: error}` | set |
| `c.text_content <- "<not markup>"` in a function | error | set, escaped |
| in an `over` lambda, the last value | error | `<u>last</u>` |
| in a class's handler, on an element it made | page error | set |
| `a.inner_html <-- "…"` then `a.text_content <- "after"` | error | `after` |
| a child's cell at file level, `b.n <- 5`, then read: js | `Private field '#undefined'` | `re: 5` |
| the same, erlang and rust | `re: 5`, then `set!(7)` `re: 7` | the same |

Not probed: a field set on another file's actor held in a cell (its dependency path is unchanged).
