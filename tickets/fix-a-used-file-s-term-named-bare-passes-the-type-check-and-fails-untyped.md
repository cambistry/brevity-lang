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
