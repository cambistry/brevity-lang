---
created: 2026-12-01
---
# Design: an untyped bind of a call takes the call's known type?

From `a-forwarded-reply-carries-the-ty-it-came-with`. A value bound untyped from a call, then
replied, goes out untagged, though the call's type is known:

```brevity
@instanceTag = (c Boolean) {
  b = @Box()
  s = b.one()            // @one = { return 1 }
  return s               // re: [1], no ty
}
@read = {
  text, version = config.read()     // File's document: (Text | null, Text | null)
  return text, version              // no ty
}
@meta = {
  :modified, :path = config
  return modified, path             // no ty
}
```

Today it's a rule: `__tests__/keywords/if.test.js:917` "claims no type for an untyped bind
from an instance call", and `src/call_types.js` ("an unannotated bind of it takes none"). It
conflicts with `notes/untyped-messages-are-suspect-2026-11-27.md` (a function's one known return
type is the sender's knowledge). Also `services/file.fs.test.js:64,79`,
`services/file_views.fs.test.js:182`.

Decide: does an untyped bind of a call whose reply type is known (a class of the file, a
document) take that type, as a typed bind would? If so, the rule's test changes and these
replies carry `ty` on every target.
