---
created: 2026-12-31
branch: t/fix-a-read-of-a-field-a-list-hasn-t-says-only-that-it-has-no-type
---
# Fix: a read of a field a List hasn't, in a reply or an untyped bind, says only that it has no type

Follow-up of `a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors` (its review,
2026-12-31), on `t/parse-errors-and-diagnostics-say-what-is-wrong` at 1a0c37156; `main` the same.

Problem: a scalar's missing field is refused naming it wherever it stands; a List's only in a typed bind.

```brevity
@go = (l List[Integer]) -> { return l.nope }
```

gives "A reply's value has no type: nothing gives one. Write it: 'v T = …', then reply v", and `return l.size`
the same, where `s Integer = l.size` gives "'l.size': a List[Integer] has no field 'size' (line 2)".

Expect: a read of a field a List, a Map or a tuple hasn't is refused naming it (`'l.nope': a List[Integer] has
no field 'nope'`) in a reply, an untyped bind, an arg and an interpolation, before any "needs a type"; a front
test of each.

## Done

- **`src/typing.js` `field`:** a field read that `fieldTy` can't type was refused by name only when every member was a scalar (`FIELDLESS`). A List, a Map and a tuple now join them: a List and a Map have no fields, and a tuple has only its own names and slots. So the refusal comes where the read is typed, before any "has no type". A tuple is shown as "a tuple (a: Integer, b: Text)".
- **`src/parser.js`:** an interpolation's parts are lexed apart, so their tokens had no file line. They now take the string's line, and `linesKnown()` lets nodes read from them keep it. So an error in a part names its line, a Text's missing field included, which said none on `main`.
- **Tests:** `list_validation.front.test.js` has a new describe: a List's field read as a reply, in an untyped bind, as an arg and in an interpolation, a Map's read as a reply, and a tuple's missing name read from a reply. Front: 6054 pass. js: 5136 pass.

### Probed

| case | main | branch |
|---|---|---|
| `return l.nope` / `return l.size` | "A reply's value has no type" | `'l.nope': a List[Integer] has no field 'nope' (line 1)` |
| `v = l.nope` | "'v' needs a type: nothing gives its value one" | names the field, line 2 |
| `List.size(l.nope)` | names the field (line 1) | the same |
| `"#{l.nope}"`, `"#{t.upper}"` | names the field, no line | the same, with its line |
| `return m.nope` (a Map) | "has no type" | `'m.nope': a Map[Text, Integer] has no field 'nope'` |
| `return two().c` (a tuple) | "has no type" | `'(…).c': a tuple (a: Integer, b: Text) has no field 'c'` |
