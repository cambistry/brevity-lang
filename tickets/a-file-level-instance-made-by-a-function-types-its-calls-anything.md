---
created: 2026-12-28
---
# Fix: a file-level instance made by a function types its calls `Anything`

From `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag` (2026-12-28).

Problem:

```brevity
Counter = (n Integer) -> *{
  @get = () -> value: n
}
mk = () -> Counter(10)
fb = mk()
fc = Counter(3)
@fileNamed = { fb.get() }    // .get() typed Anything; expect [{ value: Integer }]
@fileDirect = { fc.get() }   // [{ value: Integer }]
@local = {
  b = mk()
  return b.get()             // [{ value: Integer }]
}
```

A file-level name bound to an instance a function makes (`fb = mk()`) has its member calls typed
`Anything`; a local bound the same way, or a file-level one bound to a construction, has the call's
reply type.

Expect: `fb.get()` is typed by its reply, as the others are. Every value is typed
(notes/every-name-is-typed-2026-12-08.md): this is a gap in the typer.

`src/call_types.js` `fieldsOf` gives no forward fields for a lone `Anything` because of it (a
forward typed `Anything` while its reply is named, `__tests__/types/value_types.test.js`
`@fileNamed`): once the call is typed, that exclusion goes.

Tests: a `front` test that the call is typed by its reply, file-level and local alike.

## Closed (2026-12-29)

Merged into `a-call-s-reply-doesn-t-give-its-type-everywhere-it-s-read`.
