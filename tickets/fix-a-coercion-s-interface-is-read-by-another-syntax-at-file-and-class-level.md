---
created: 2026-12-29
---
# Fix: a coercion's interface is read by another syntax at file and class level

From `every-name-and-call-has-its-type`'s review (2026-12-29), a follow-up of
`a-reply-held-whole-is-typed-by-what-its-source-says`.

Problem: `x = y as { … }` in a body reads its interface as a service document does (src/parser.js
`coercedToShape`, `parseInlineIface`); at file or class level the same text is a `ServiceCoercion`, read by
`parseServiceConstraint`, where `(Integer)` is a slot named `Integer` with no type, accepted silently.

```brevity
pass = (x Anything) -> x
@Box = (n Integer) -> *{ @get = () -> { return n } }
fl = pass(@Box(11)) as { get () -> (Integer) }
@fileLevel = { return fl.get() }     \ "'fl.get()' gives several values": its reply is a slot named Integer
@body = {
  x = pass(@Box(11)) as { get () -> (Integer) }
  return x.get()                     \ 11, an Integer
}
```

Expect: one reading of a coercion's interface wherever it stands, the document's; a slot with no type
refused where it's written. The class-level coercions in the tests (`classes/wrapped.test.js`,
`front/services/dependency_injection.front.test.js`) read alike.

Tests: a `front` test of the file-level and class-level forms' types, and of the untyped slot refused; a
runtime test of the file-level one, every target.
