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

## Done

- **Cause:** a document written for a dependency was read in the file's own type scope, so its `Face` resolved to the bare address `Face`, a type nothing here declares. `f = Model.face("a")` held that, and `f.title` found no field. `f Model::Face = …` resolved through the dependency, to `./model:Face`. A supplied document's reply is already `./model:Face`.
- **Fix:** inside a written document, each type it declares (`__typeDecls`, and its classes in `__types`) is bound to its address through the dependency:
  - `writtenDocumentBindings(path, doc)` in `src/service_doc.js`, beside `fileScope`;
  - `typeScope(…).binding(more)` in `src/wire_types.js`, the same scope with more bindings;
  - `src/parser_types.js` reads a Dependency's document in that scope.
- **Test:** `__tests__/front/types/written_document_types.front.test.js`: the untyped bind is `f ./model:Face`, its field `t Text`; the typed bind is `./model:Face` too. Front: 6050 pass. js: 5136 pass.

### Probed (js compile, main | branch)

| form | main | branch |
|---|---|---|
| `f Model::Face = Model.face("a"); return f.title` | compiles | compiles |
| `f = Model.face("a"); return f.title` | `A reply's value has no type: nothing gives one` | compiles |
| `return Model.face("a").title` | compiles | compiles |
| `return Model.face("a")` | compiles | compiles |
| the untyped bind's `ty` | `Face` | `./model:Face` |
