---
created: 2026-12-27
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-list-of-elements-should-be-a-template-s-children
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
- Follow-ups from review: `a-live-text-s-fixed-parts-are-read-where-it-s-made` (top of To Do),
  `add-title-and-script-to-the-html-document-as-text-elements` (Inbox).

## Done

Built as the decisions above say (notes/element-content-by-type-2026-12-27.md, on the branch).

- **Lexer** (src/lexer.js): each element's content is read both ways, as text (`children`) and as
  nodes (`nodes`, `{ expr }` a `slot`), over the same span: the close tag as text finds it.
  `\{` writes `{`, so a literal `{{` is `\{\{`; `\{{` is a `{` and then a slot (the user,
  2026-12-27: one may want a literal `{` before a slot).
- **Parser** (src/parser.js `takesTextOnly`, `domContent`): the element's type from the
  services' documents it's given picks one; text-only elements are marked `textOnly`.
- **Lifting** (src/extract_passes.js): a slot that reads no cell is a `value` child, made in place
  (an element thunk named in one is its element, as `{{ }}` had it); one that reads a cell is a
  hole (`slotHole`). A text-only element's content with a hole that reads a cell is one hole
  replying the whole text; with none, its holes are made once (`strinterp`).
- **Checks** (src/validate.js): a slot's value against its element's children type
  (`checkNodeSlots`); a hole from `{{ }}` holding an element or a List refused (`checkTextHoles`);
  a text-only element read without its document refused. The manifest
  (src/codegen/browser/dom_documents.js): a TextElement's children are `Text`, a mixed element's
  `List[Text | Element]`.
- **Codegen**, all three: a `value` child; a text-only element's `children` one value. Its tag per
  position is the value's type (src/codegen/dom_new_ty.js `tagOf`, typeTag), decided once.
- **Page run time** (src/codegen/browser/runtime.js): children read by their tags (they were never
  read: a per-position tag list fell through), a List's items each a node, a List of one by its
  tag; a hole's nodes replaced whole. The page's boot now parses with the services' documents.
- **Found on the way, fixed:** a handler (`onclick={ … }`) beside a slot whose List a lambda
  makes: the lambda and the handler's function had one number, so each item came out as the
  handler's address. A handler's function is now named by its place as a hole's is, and a hole's
  renaming leaves a lambda's arm alone (src/fn_arms.js). It also fixes `'@0' names both a hole
  and a function` for `<div onscroll={ … }><p>{{ n }}</p></div>`, on `main`.
- **Found on the way, fixed:** rust doubled every literal brace of a template's text run with no
  `#{ }` (`a { b }` went out `a {{ b }}`): its `format!` escaping was used without `format!`.

Tests: `__tests__/xml/node_slots.test.js` (every target: a Text from a param, a List, a call, an
escape), `__tests__/html/node_slots.dom.test.js` (a page: a List made in a function, element and
Text slots, a live List replaced whole, a live `<style>`; refusals),
`__tests__/xml/text_interpolation.front.test.js` (the content rule), and the existing tests moved
to the rule (`<style>` one Text, `textarea(children: "x")`, `div(children: [1])` refused,
`{ #badge() }`, `{ para }`).

Filed: `a-live-attribute-s-text-is-joined-by-its-maker` (top of To Do), the attribute half.

**Accepted with the refusal (the user, 2026-12-27);** it is a regression from `main` until
`a-live-text-s-fixed-parts-are-read-where-it-s-made` lands. Was: **for the user to confirm:** a text-only element whose live text reads
a name local to where it's made, or splices a cell with `#{ }`, is refused: rebuilt whole in one
hole, it reads only its actor's state, as a live string does. `main` compiles
`@f = (t Text) -> <style>a { color: {{ c }}; x: #{t} }</style>` (each piece its own Text node).

### Probed

Compiled on js, erlang and rust, `main` beside the branch (the same on all three); the page
shapes run in WebKit.

| Shape | `main` | branch |
|---|---|---|
| `<ul>{ over(xs) (x Text) -> <li>{ x }</li> }</ul>` in a function | compiles, renders `{ over… }` as text | a `<li>` each |
| the same reading a cell, at file level | `'x' is not defined` | live; three items, then one |
| in a class's function | text | a `<li>` each (WebKit) |
| `ps = over(…) -> <p>{ x }</p>`, then `<div>{ ps }</div>` (a lambda's List) | text | the `<p>`s (WebKit) |
| `<style>a { color: {{ c }}; }</style>`, `c` a cell, file level | live | live, replaced whole |
| `(t Text) -> <style>… {{ t }} …</style>` | `'t' is not defined` | made once (WebKit: `teal`) |
| `(t Text) -> <style>{{ c }} … #{t}</style>` | compiles | refused (above: the user's) |
| `<p>a { b } c</p>`, prose braces | text | `'b' is not defined` (the rule: `\{`) |
| `<div>{{ #badge() }}</div>`, an element | the `<span>` | refused: `{ #badge() }` |
| `(k Integer) -> <div>{ k }</div>` | text `{ k }` | refused: `{{ k }}` |
| `div(children: [1])` | compiles | refused, `List[Text \| HTML::Element]` |
| `textarea(children: ["x"])` / `textarea(children: "x")` | ok / refused | refused / ok |

| `<ul @n *Integer = 0>{ over(xs) … }</ul>`, an attribute-block element | text | a `<li>` each (WebKit) |
| `{ if (t == "a") s else t }`, a Text or an element | text | the `<span>`, then `z` (WebKit) |
| `<ul onclick={ … }>{ over(…) -> <li>…</li> }</ul>` | text | the `<li>`s; a click counted |
| `<div onscroll={ n <- n + 1 }><p>{{ n }}</p></div>` | `'@0' names both a hole and a function` | compiles |
| `<div>\{{ x }}</div>` (js, erlang, rust) | the text `{{ x }}` | `{`, `x`, `}` |
| `<div>\{\{ x }}</div>` (js, erlang, rust) | the text `{{ x }}` | the same |

Not probed: a slot whose string holds its own element's close tag (`<p>{ "</p>" }</p>`), which
ends at that tag by the decision, as HTML's raw text does.
