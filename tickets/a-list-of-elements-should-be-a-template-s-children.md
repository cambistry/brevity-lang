---
created: 2026-12-27
blocked: design
---
# A List of elements should be a template's children

Found writing the board's page in Brevity (2026-12-27); the examples viewer hit it first
(notes/session-2026-11-07-examples-viewer.md, "No list → children").

Problem: a List of elements as a child renders as nothing, or as its own source text, with no
error:

```brevity
use document
use :ul, :li = HTML
items = List.map(["a", "b"]) (t Text) -> { <li class="card">#{t}</li> }
list = <ul id="list">{ items }</ul>
body = document.body()
body.append!(list)
```

renders `<ul id="list">{ items }</ul>`. With the items made by `li(class:, children: [t])` the
`ul` is empty.

Want: a List of DOM nodes in a child slot gives each as a child, in order (Decisions).

## Decisions (2026-12-27, with the user)

- **The form is `{ items }`,** the element child slot (`{ expr }`, a closure followed live,
  notes/reactive-reads-2026-12-04.md). A child slot holds children: a List of DOM nodes, each an
  element or a Text, in order; or one node, an element or a Text. When the closure's reads change,
  the new children replace the old; one that reads no cell is made once.
- A slot of any other type is refused at compile time.

Done when: dom tests (`__tests__/html/`) for a List as children, empty and of one; a cell's List
replaced; and a child slot of a type it can't hold refused at compile time, not rendered as its
text.

## Decisions on the form (2026-12-27, with the user)

Supersedes, for element content, notes/scoped-styles-2026-11-09.md "Decided (2026-11-10)": its
"a lone `{` or `}` in content is literal text".

- **`{ expr }` is a child slot in element content and in the `children` field** alike:
  `<ul>{ items }</ul>` and `<ul children={ items }></ul>`. Its value: one DOM node (an element or a
  Text) or a List of them. A closure, followed live as any `{ }` is; one that reads no cell is
  made once.
- **`{{ expr }}` stays text interpolation** (reactive, notes/live-text-holes-2026-12-05.md); `#{ }`
  the snapshot splice.
- **A literal `{` in content is written `\{`** (the escape already there, `xmlTextPiece`); a lone
  `}` stays literal.
- **Default taken, the user to confirm:** `<style>` and `<script>` are raw-text elements, as in
  HTML: a lone brace in them stays literal (CSS reads as CSS), `{{ }}` still live there.
- `children={ … }` beside content is refused.
