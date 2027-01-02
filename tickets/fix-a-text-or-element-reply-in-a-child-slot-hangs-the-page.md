---
created: 2026-12-31
branch: t/fix-a-text-or-element-reply-in-a-child-slot-hangs-the-page
---
# Fix: a `Text | Element` reply in a child slot hangs the page

Found while trying a proposed ticket page for the web board (2026-12-31): its `fieldOf` makes a front-matter
address into a link and leaves any other value as Text. On `main` (f21a10936).

Problem: when the reply is the `Element` arm, the page hangs. Its main thread doesn't return (a `page.evaluate`
times out at 30 s), and nothing is logged:

```brevity
use document
use :Element, :a, :span, :div = HTML
f = (v Text) : Text | Element -> if (Text.starts_with(v, "h")) <a href="#{v}">#{v}</a> else v
document.body().append!(<div id="done"><span>{ f("hi") }</span></div>)
```

It hangs the same way inside `over` (`{ over(["hi", "xi"]) (s Text) -> <span>{ f(s) }</span> }`). With `f("xi")`,
the Text arm, it renders `<span>xi</span>`. A reply typed `: Element` alone renders `<span><a href="hi">hi</a></span>`.

Expect: `<div id="done"><span><a href="hi">hi</a></span></div>`. A child slot takes a value of either arm,
whichever it is, and a value no arm takes fails with an error, never a hang.

Related: `fix-an-element-typed-reply-or-list-of-element-isn-t-taken-as-an-html-element` (a boot failure with a
message; this is a hang with none).

## Done

- **Cause:** `f`'s reply is its `if`, typed `HTML:a | Text`, taken as the declared `Text | HTML:Element`. The as-check (`covers` in `src/as_check.js`) took a member as covered only when the type named it, so `HTML:a` wasn't, and the value was lowered to an ask: `this.#askAs(_h, "Text | Element", …)`, an `$as` sent to the element. An element answered nothing to an op it hasn't (`src/codegen/browser/runtime.js`, a bare `return`), so the call never came back: the hang.
- **Fix:**
  - `lowerAs(ast, supertypes)`: validate passes the classes' ancestry it already builds for `assignable` (`inClasses(actorByName).supertypes`, the file's classes and the documents'). `covers` counts a member whose ancestors include one the type names: `HTML:a` is an `HTML:ParentElement`, an `HTML:Element`, an `HTML:Node`. No ask, at each of its three uses.
  - An element refuses an op it has no answer for (a `$`-op, or a name it hasn't), `ex: { <op>: 'unhandled' }`, as any actor and the page's other services do. A caller is told, never left waiting.
- **Filed from it:** `fix-an-element-s-value-child-of-a-union-is-tagged-with-the-union-s-text`: the span's `$new` is tagged `children: ['Text | Element']`, the union's display text, decided in each codegen. It doesn't hang anything (the host reads the value itself), and it's a restructure of its own, on every target.
- **Tests:**
  - `__tests__/html/node_slots.dom.test.js`, a describe: the ticket's page, `f("hi")` alone and over `["hi", "xi"]`: `<span><a href="hi">hi</a></span>` and `…<span>xi</span>`.
  - `__tests__/html/element.dom.test.js`: an `$as` and an op an element hasn't, each `unhandled`.
  - `__tests__/front/types/held_actor_as.front.test.js`, a describe: the reply isn't asked (0 asks; 1 on `main`).
  - Both dom cases fail on `main`'s code. Front 6049, js 5136, dom 794 pass, shuffled.

### Probed

| | main | branch |
|---|---|---|
| `f("hi")` in a slot (browser compile) | `askAs(_h, "Text \| Element", …)`; the page hangs | no ask; `<span><a href="hi">hi</a></span>` |
| over `["hi", "xi"]` | the same ask | no ask; both spans |
| `$as` to an element | no reply | `ex: { $as: 'unhandled' }` |
| an op an element hasn't | no reply | `ex: { no_such: 'unhandled' }` |
