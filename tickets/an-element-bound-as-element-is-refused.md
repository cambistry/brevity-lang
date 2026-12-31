---
created: 2026-12-27
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-element-bound-as-element-is-refused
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

Expect: an `li` is an `Element` (src/codegen/browser/dom_documents.js, `:li` extends it): the bind
holds it, and `list.append!(c)` appends it. A dom test (`__tests__/html/`).

## Done

On `t/the-page-takes-its-elements-and-live-texts`, commit 5b6e9c249.

Three things stood in the way, each fixed in the front end:

- A bare `Element` stayed bare (`'Element'`) where the document's own signatures say
  `HTML:Element`, so `list.append!(c)` refused it once the bind passed. `resolveTypeNames`
  encodes a bare name a dependency's document declares by that document's address; the file's
  own names win, and one two documents declare under two addresses stays as written.
- validate read the bind as an `as` conversion of `li`. A bind its construction already fits
  (`assignable`, with the classes' ancestry) isn't one.
- Every target then sent `$as` to the new `li` (each codegen decides this for a typed bind of
  a construction), and the page hung on its reply. `lowerAs` binds a construction whose class is
  of the bind's type as that actor, `declared` dropped, as it already did for a name holding one;
  it takes the ancestry from validate.
- Tests: `__tests__/html/element_bind.dom.test.js` (a page: two `li`s appended through the typed
  bind); `__tests__/front/html/element.front.test.js` (the bind is `c HTML:Element`, undeclared).

### Probed

| What | Result |
|---|---|
| the new front and dom tests without the src change | 1 fails each (the dom one times out) |
| generated js, typed bind vs `c = li(…)` | identical |
| front project | 5995 passed |
| dom `__tests__/html/` | 674 passed |
| js project | 5102 passed |

Not done: each codegen still decides on its own that a typed bind of a construction asks `$as`
(`genDepConstructorAsAssign`, `genErlDepConstructorAsAssign`, `genRustDepConstructorAsAssign`);
this branch only keeps a fitting one from reaching them.
