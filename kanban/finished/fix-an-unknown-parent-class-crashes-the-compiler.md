---
created: 2026-11-30
---
# Fix: a subclass of a name that isn't in scope should be a resolve error

```brevity
@Box = *{ @get = () -> 1 }
@Big = Box ^ *{
  super()
}
@f = () -> 1
```

Problem: `Box` isn't in scope (the class is `@Box`), and the compiler crashes with an internal
error: `TypeError: Cannot read properties of undefined (reading 'supertypes')`, from
`resolveSuperclassChain` (src/subclass.js) called by `lowerSuperCalls` (src/super_calls.js)
during the parse.

Expected: the ordinary resolve error a name that isn't in scope gets elsewhere
(`'Box' isn't in scope — the public class is '@Box'`).
