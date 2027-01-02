---
created: 2026-12-31
branch: t/fix-a-used-file-s-term-named-bare-passes-the-type-check-and-fails-untyped
---
# Fix: a used file's term named bare passes the type check, then fails untyped

Found building the web board (notes/web-board-rewrite-2026-12-31.md).

Problem: in a page whose `/b/model.bv` declares `term Face(title: Text, badges: List[Text])` and `@face = (slug Text) : Face -> …`, another script writes

```brevity
use Model = "./model"
C = (@slug: Text) -> *{
  title *Text = ""
  sub Model.face(slug), (f Face) -> { title <- f.title }
}
```

It fails with the internal `No type for this DotAccessExpr` (validate.js). `src/type_names.js` says a dependency's type is reached through it (`Model::Face`), and `(f Model::Face)` compiles. But its loop "A type or class a dependency's document declares is a type here, bare" lets `Face` through, and nothing gives it a type.

Expect: `Face` refused where it's written, `'Face' is not a type`, as any unbound name is. A written document's own types, bare inside it, stay as they are.

## Done

- **The rule, from the notes:** a dependency's class is named bare (`w W = Svc.W!()`, notes/session-2026-11-01-public-classes-across-files.md), and `w Svc::W` is refused, because `::` names types (notes/session-2026-11-02-injected-actors-in-place.md, `src/public_classes.js`). A dependency's term is reached through it (`Svc::Point`, notes/type-keyword-and-actor-scoped-types-2026-11-13.md). The loop in `src/type_names.js` added a document's terms bare along with its classes. It now adds its classes only, so `f Face` is `'Face' is not a type` where it's written.
- **A document written here** (`use Svc = "./svc" as { term Point(…) … }`) had relied on that loop for its own types, bare inside the document (`n () -> (Point)`). Those are now in scope inside it and only there: the document's own names are passed to the visit of the dependency and of its document.
- **Tests:**
  - `__tests__/types/type_imports.front.test.js`: bare refused, `Geom::Point` accepted, and a written document naming its own term bare inside it.
  - `__tests__/front/syntax/type_names.front.test.js`: a written document's term named bare outside it is refused.
  - Front: 6052 pass. js: 5136 pass.

### Probed (js; the ticket's model)

| form | main | branch |
|---|---|---|
| `sub Model.face(slug), (f Face) -> { title <- f.title }` | `'f.title': a Face has no field 'title'` | `'Face' is not a type` |
| `f Face = Model.face("a")` then `f.title` | "A reply's value has no type" | `'Face' is not a type` |
| the same with `Model::Face` | compiles | compiles |
| `use :Face, :face = …`, then `f Face` | compiles | compiles |
| `f = Model.face("a")` (untyped) | compiles | compiles |
| `(w Counter)`, `w W = Svc.W!()` (classes, bare) | compiles | compiles (the js project's `public_class_across_files`) |
| a written `as { term Point(…); n () -> (Point) }`, then `p Point` outside it | compiles | `'Point' is not a type` |

- **Found, not this ticket's:** with a written document, `f = Model.face("a")` untyped and then `f.title` is "A reply's value has no type", on `main` too, where `f Model::Face = …` compiles. Filed as `fix-a-field-of-a-written-document-s-term-on-an-untyped-bind-has-no-type`.
