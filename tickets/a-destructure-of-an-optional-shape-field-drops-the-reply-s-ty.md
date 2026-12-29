---
created: 2026-12-07
---
# Fix: a destructure of an optional shape field drops the reply's ty

Found rewriting tests off `Tuple` (`a-tuple-is-a-form-not-a-type`, `object_reply_named`).

Problem:

```brevity
@f = {
  o (Integer?, Integer, k: Integer?) = (null, 2, k: 3)
  _, p, :k = o
  return :p, :k        \ the reply goes out with no ty at all
}
```

Expect: the reply carries its `ty` with no types written.

Writing the items' types (`p Integer, :k Integer?`) gives the reply its `ty` today. A destructure
takes its items' types from the shape (src/call_types.js), but an optional (`T?`) entry seems to
leave the item untyped, and an untyped item drops the whole reply's tags. Check js, erlang and rust.
