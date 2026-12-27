---
created: 2026-12-27
---
# Fix: an element bound as `Element` is refused at the page's boot

Found probing `an-element-appended-inside-a-function-arrives-as-its-address-text` (2026-12-27); on
`main` too.

Problem: a constructed element bound with the type its own error names fails the page's boot:

```brevity
use document
use :ul, :li = HTML
list = <ul id="list"></ul>
go! = (t Text) -> {
  c Element = li(children: [t])
  list.append!(c)
}
go!("a")
```

`No matching 'as' clause in service 'li' for type 'Element'`. (`c HTML::Element = …` is refused at
compile time: "'HTML::Element' names a class, and '::' is for types — annotate it 'c Element'".)

Expected: an `li` is an `Element` (src/codegen/browser/dom_documents.js, `:li` extends it): the
bind holds it, and `list.append!(c)` appends it. A dom test (`__tests__/html/`).
