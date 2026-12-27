---
created: 2026-12-27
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

Supersedes, for element content, notes/scoped-styles-2026-11-09.md "Decided (2026-11-10)" (a
lone `{` in content is literal text) and the earlier drafts of this section.

- **An element's content takes its form from its children slot's type** (the service's manifest),
  a language rule, not a list of tags.
- **Text-only elements** (HTML's raw and escapable raw text: `style`, `script`, `textarea`,
  `title`) take their content as **one Text**, not a List: a Text, or a live Text's address. A
  list can't be passed there, so the service subscribes to the field whole and replaces it whole.
  The articulation into runs and holes is the calling actor's: to it the content is a piece of
  text, by text's rules: `{{ }}` a live hole, `#{ }` a snapshot, a lone brace literal. CSS reads
  as CSS.
- **Mixed elements** (`div`, `p`, `pre`, `code`, …) take a **List of nodes**. In their content
  `{ expr }` is a node slot: a Text, an element, or a List of them, made once where the element
  is built unless it reads a cell (then followed live). A literal `{` is `\{`. A run with `{{ }}`
  in it is one live Text child; an element in `{{ }}` is refused (not a Text).
- So `<ul>{ over @lines, line -> <li>{ line }</li> }</ul>` builds a list in a template: the slot
  reads `line`, a param, in place.

Consequences, to build or file:
- The manifest's mixed `children: List[Anything]` is tightened to a List of nodes (Text or an
  element); a child of another type is refused at compile time.
- A quoted attribute with `{{ }}` is one Text too: its parts are joined by the HTML run time today
  (`applyDomAttributes`), which should be the caller's. Filed as a follow-up, not this ticket.
- Open, the user's: the text-only field's name (`children` holding one Text, or `text`). Default
  taken: `children`.
