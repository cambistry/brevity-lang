---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/8fd9126630d5546f5f73b9f9c96a191068fd2bdd
---
# An untyped bind of a call takes the call's known type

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

## Decision (2026-12-01, the user)

**A.** An untyped bind of a call whose reply type is known (a class of the file, through its
function's shape; a service's document) takes that type, with the runtime check a typed bind
has: `s = b.one()` is `s Integer = b.one()`, and a reply that doesn't fit fails at the bind. The
same for each item of a destructure (`text, version = config.read()` takes File's
`Text | null`, `Text | null`). A call whose type isn't known stays untyped.

Then: `keywords/if.test.js:917` ("claims no type for an untyped bind from an instance call")
states the new rule and its reply carries `ty`; the File relays (`services/file.fs.test.js:64,79`,
`services/file_views.fs.test.js:182`) and `xml/class_reactive_hole.test.js`'s `@made` reply with
theirs; `src/call_types.js`'s comment ("an unannotated bind of it takes none") changes with it.
js, erlang, rust.
