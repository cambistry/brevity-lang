---
created: 2027-01-02
after: fix-a-field-of-a-written-document-s-term-on-an-untyped-bind-has-no-type
---
# Fix: a field of a dependency's term, read off an untyped bind, doesn't compile on erlang or rust
Follow-up of `fix-a-field-of-a-written-document-s-term-on-an-untyped-bind-has-no-type` (review, 2027-01-02).

Problem: the front end types the untyped bind as `./model:Face`, and js compiles and runs it; erlang and rust refuse it:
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
```
js:     → { id: '9', op: 'go', fr: 'c' }
        ← { op: { face: 'a' }, to: './model' }   answered { title: 'T', … }
        ← { id: '9', re: 'T', ty: 'Text', to: 'c' }
erlang: "Unsupported DotAccessExpr on Identifier in erlang target"
rust:   "Unsupported Rust DotAccessExpr on Identifier"
```
`return Model.face("a").title` fails alike; with the document supplied as a remote's, the same. The typed bind `f Model::Face = …` compiles on all three.

Expect: erlang and rust read the field by the lowered type, as js does; a runtime test on every target.

## Waits on

`fix-a-field-of-a-written-document-s-term-on-an-untyped-bind-has-no-type` (Accepted, not landed, 2027-01-02): this is its follow-up, and its fix builds on that branch's. Started once it lands.
