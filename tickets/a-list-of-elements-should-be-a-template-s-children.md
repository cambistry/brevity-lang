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

## Blocked

The form, the user's (asked 2026-12-27). The decision above, `{ items }`, meets
notes/scoped-styles-2026-11-09.md "Decided (2026-11-10), element content only": in content a lone
`{`/`}` is literal text (CSS and prose braces need no escape), `{{ expr }}` is the closure child,
and single-brace `{ }` is a whole field only (`class={ … }`). So `<ul>{ items }</ul>` is the text
`{ items }` by that rule. Options:

1. `<ul children={ items }></ul>`: `children` is the constructor's field (`li(children: [t])`),
   a whole field takes `{ }`. Leaning this way. Content beside it refused.
2. `<ul>{{ items }}</ul>`: the existing child hole, a List as well as one node; it's the
   reactive form, which the user called pointless for a value that doesn't change.
3. Revisit the 2026-11-10 rule: `{ expr }` a child in content again, CSS braces `\{`.

Nothing built yet. Next: the parser's element attribute `children={ … }` (or the chosen form),
the runtime's child slot taking a List of nodes (src/codegen/browser/runtime.js, the element
subscription reply), its compile-time type check, and dom tests.
