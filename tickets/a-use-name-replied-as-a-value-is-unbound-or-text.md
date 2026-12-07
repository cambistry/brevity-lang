---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/commit/343f5173e519a2751568df4a5c01253e9e9313b1
---
# A `use` name replied as a value is unbound, or goes out as Text

```brevity
use L = "./loud" as { ping () -> (Text) }
@get = { return L }
@get2 = { L }
```

On js (`main`, 2026-12-06):

- `@get` replies `re = [L]`: `L` is no js name, so the handler throws.
- `@get2` replies `"#<./loud>"` tagged by its value, `Text`: it goes out escaped, `\#<./loud>`,
  a string rather than the actor.

A dependency as a value is its address, tagged `*` as a file actor's is (`self_class.test.js`:
`class` replies `#<./c>`, `*`). `a-bind-evaluates-to-its-left-hand-side` tags a reply field
that is a `use` name or `use!(…)` `*` (`src/validate.js`, `lowerFnRefReplies`), but `@get`'s
value is still unbound, and a non-writer's tail value (an `ImplicitReturn`) isn't a reply field
there. Check erlang and rust too.
