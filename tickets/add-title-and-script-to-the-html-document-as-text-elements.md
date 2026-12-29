---
created: 2026-12-27
---
# Add title and script to the HTML document as text elements

Found reviewing `a-list-of-elements-should-be-a-template-s-children`. Its rule (an element's content
by its children slot's type, notes/element-content-by-type-2026-12-27.md) names HTML's raw and
escapable raw text elements as text-only: `style`, `script`, `textarea`, `title`.

Today: the HTML document (src/codegen/browser/dom_documents.js) declares only `style` and
`textarea`, extending `:TextElement`; `use :title = HTML` fails (`'title' is not exported by
'HTML'`), `script` too.

Expect: `title` and `script` declared, extending `:TextElement`, their content one Text; dom tests
for each.

Decide: what a `script` element's text does in a page (run, or not) is a question for its design.
