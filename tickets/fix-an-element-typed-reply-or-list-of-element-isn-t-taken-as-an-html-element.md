---
created: 2026-12-31
after: an-element-bound-as-element-is-refused
---
# Fix: an `Element` reply type, or a `List[Element]`, isn't taken as an `HTML:Element`

From the review of `an-element-bound-as-element-is-refused` (2026-12-31). That child writes a bare name a
dependency's document declares by its address (src/type_names.js: `Element` as `HTML:Element`), so a bind,
a param and a cell typed `Element` hold an `li`; a function's reply typed `: Element`, and a List of
`Element`, still don't reach `append!` as one. On `main` (748ed2e87) and
`t/the-page-takes-its-elements-and-live-texts` alike.

Problem:

```brevity
use document
use :ul, :li = HTML
body = document.body()
list = <ul id="list"></ul>
body.append!(list)
mk = (t Text) : Element -> li(children: [t])
list.append!(mk("a"))
```

```brevity
use document
use :ul, :li = HTML
body = document.body()
list = <ul id="list"></ul>
body.append!(list)
go! = () -> {
  cs List[Element] = [li(children: ["a"]), li(children: ["b"])]
  list.append!(cs[1])
}
go!()
```

Each fails the page's boot: `'ul.append!()' arguments don't match any signature: (HTML::Element) | (Text) |
(List[Anything]) | (items: List[Anything]). positional arg 1: expected HTML::Element, …`

Expect: the first page's list is `<li>a</li>`, the second's `<li>b</li>`: every type written `Element`, a
reply's and a List's element's included, is `HTML:Element`, decided once in the front end.

Tests: both pages in `__tests__/html/element_bind.dom.test.js`.
