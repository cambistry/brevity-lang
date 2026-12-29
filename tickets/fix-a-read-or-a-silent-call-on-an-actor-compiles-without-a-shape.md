---
created: 2026-12-29
---
# Fix: a read or a silent call on an Actor compiles without a shape

From `every-name-and-call-has-its-type`'s review (2026-12-29), a follow-up of
`a-reply-held-whole-is-typed-by-what-its-source-says`.

Problem: a call on a value typed `Actor` or `Anything` is refused (notes/a-send-needs-a-shape-2026-12-29.md);
a published value's read and a silent call, both sends, compile, on `main` too.

```brevity
@Box = (n Integer) -> *{
  @n *Integer = 1
  @ping. = () -> { }
}
@read = (a Actor) -> { return a.n }        \ compiles; expect refused, as `a.who()` is
@silent. = (a Actor) -> { a.ping. }        \ compiles; expect refused
```

Expect: both refused with the call's message (`Cannot … 'a' is Actor, which gives no ops to send. Coerce it
to a shape with 'as'`), decided where the call's is (src/typing.js `send`), and typed by the shape once
coerced (`(a as @Box).n`, the note's `b = x.fetch`).

Tests: a `front` test of each refusal and of each coerced read's type; a runtime test of the coerced read,
every target.
