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

Want: a List of elements in a child slot gives each as a child, in order; a reactive one
(`{{ items }}`, a cell holding a List) puts the new list's elements in place of the old.

Decide (the user's): the form. `{ items }` and `{{ items }}` as for one element (the viewer's
"Fixed" note: an element-valued `{ expr }` child takes the slot), or another.

Done when: dom tests (`__tests__/html/`) for a List as children, empty and of one; a cell's List
replaced; and a child slot of a type it can't hold refused at compile time, not rendered as its
text.
