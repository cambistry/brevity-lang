---
created: 2027-01-01
branch: t/fix-a-field-of-a-written-document-s-term-on-an-untyped-bind-has-no-type
---
# Fix: a field of a written document's term, on an untyped bind, has no type

Found working `fix-a-used-file-s-term-named-bare-passes-the-type-check-and-fails-untyped`.

Problem:

```brevity
use Model = "./model" as {
  term Face(title: Text, badges: List[Text])
  face (Text) -> (Face)
}
@go = {
  f = Model.face("a")
  return f.title
}
```

fails with "A reply's value has no type: nothing gives one. Write it: 'v T = …', then reply v". `f Model::Face = Model.face("a")` and `return Model.face("a")` compile, and with the document supplied rather than written, the untyped bind's `f.title` compiles too. So the bind takes the reply's type as the document writes it, `Face`, and `f.title` doesn't find the term's fields through it.

Expect: the untyped bind holds `Model::Face`, and `f.title` is a Text.
