---
created: 2026-12-27
---
# Fix: an element appended inside a function arrives as its address's text

Found writing the board's page in Brevity (2026-12-27). Blocks every list a page renders: a loop
can't be at file level, so its appends are in a function.

Problem: at file level an element appended goes in as an element; inside a function, handler or
`@x.` it goes in as text, its address shown:

```brevity
use document
use :ul, :li = HTML
list = <ul id="list"></ul>
body = document.body()
body.append!(list)
one! = (t Text) -> {
  card = <li class="card">#{t}</li>
  list.append!(card)
}
one!("a")
```

renders `<ul id="list">\#&lt;HTML:li:1&gt;</ul>`. The same with `body = document.body()` bound in the
function, a constructor (`li(class: "card", children: [t])`), the element built in the arg, a
`repeat` loop, or a handler.

Why: at file level the call is sent with its tags fixed at compile time
(`this.#send([[this.#b_list], "append!"], this.#b_body, [["HTML:ul"]])`); in a function it goes
through `#_childRead(_bv_ans, …, [[card__1], "append!"], …)` → `#childSend`, which works the tags
out at run time (`BvObject.argsTy`) and tags the element's address `Text`
(src/codegen/javascript/classes.js `#childSend`). The arg's type is known at compile time
(`HTML:li`): its tag should be the lowered tree's, as the file level's is
(notes/codegen-decides-nothing-2026-12-22.md).

Expected: an element appended in a function goes in as an element, as at file level. A dom test
(`__tests__/html/`) for a function, a handler and a loop.
