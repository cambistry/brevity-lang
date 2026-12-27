---
created: 2026-12-27
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-element-appended-inside-a-function-arrives-as-its-address-text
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
function, the element built in the arg, a `repeat` loop, or a handler. (Found in building: only a
constructed element, `li(class: "card", children: [t])`; one a template makes, `<li>#{t}</li>`, is
appended as itself.)

Why: at file level the call is sent with its tags fixed at compile time
(`this.#send([[this.#b_list], "append!"], this.#b_body, [["HTML:ul"]])`); in a function it goes
through `#_childRead(_bv_ans, …, [[card__1], "append!"], …)` → `#childSend`, which works the tags
out at run time (`BvObject.argsTy`) and tags the element's address `Text`
(src/codegen/javascript/classes.js `#childSend`). The arg's type is known at compile time
(`HTML:li`): its tag should be the lowered tree's, as the file level's is
(notes/codegen-decides-nothing-2026-12-22.md).

Expected: an element appended in a function goes in as an element, as at file level. A dom test
(`__tests__/html/`) for a function, a handler and a loop.

## Done

The cause is narrower than the ticket's "Why": not the call's tags but the value. `$new`'s reply
(`#sendNew`, src/codegen/javascript/classes.js) was held as a bare `'#<…>'` string, so a run-time
tag read it as `Text` (`BvObject.argsTy` → `_bvTyOf`). A template's element comes through `#_read`,
whose reply keeps its tags, so it was sent right. Now the actor `$new` makes is held as a reply's
actor is (notes/typed-tree-target-values-2026-12-15.md): its address and its reply's tag, a
`BvAddr`, by `_bvByTag` (the reply's `ty`, `HTML:li`). An address under us (`#<:…>`) and a value
type's tag stay as they were.

- Tried first and dropped: tagging every held actor's call at compile time (`argTag`) in
  `genExpr`'s child-send branches. It broke `functions/overload_in_process`: a class instance's
  compile-time tag is its name (`"B"`), where the receiver's overload wants its maker's tag.
- No new copy of a shared rule: the tag is the reply's, read as `_bvByTag` reads any address slot.
  js only: the DOM is the browser's, and erlang and rust hold `$new`'s reply as their own handles.
- Tests: `__tests__/html/element.dom.test.js` "an element a function binds": a `repeat` loop in a
  function the file calls, appending to a file binding's element; a handler appending a constructed
  one to the body it looked up. Both fail on `main` (`\#&lt;HTML:li:1&gt;…`).
- Filed: `an-element-bound-as-element-is-refused` (Exterminate), found probing.

### Probed

WebKit (Playwright), each shape a page compiled in the browser, `main` beside the branch.

| Shape | `main` | branch |
|---|---|---|
| a `repeat` loop in a function, `card = li(…)`, `list.append!(card)` (file's `list`) | `\#<HTML:li:1>…` as text | `<li>a</li><li>b</li><li>c</li>` |
| the same with `card = <li>#{t}</li>` | appended | appended |
| a handler, `b = document.body()` in it, `b.append!(li(…))` bound | as text | appended |
| built in the arg, `list.append!(li(children: [t]))`, in a function | as text | appended |
| an `over` lambda in a function, `c = li(…)`, `list.append!(c)` | as text | appended |
| a class's handler, `b.append!(c)` | as text | appended |
| `c Element = li(…)` in a function | boot fails: no `$as` clause | the same (filed) |
| `body.append!(div(id: "a"))` at file level | `op_one_bracketed` | the same (`an-element-constructed-in-an-append-s-arg-fails-the-page-s-boot`) |

Not probed: erlang and rust (no DOM there); a remote class instance a function constructs through
`#sendNew` (the js project's tests of it pass).
