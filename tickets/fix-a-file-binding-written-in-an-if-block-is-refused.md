---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-a-file-binding-written-in-an-if-block-is-refused
---
# Fix: a file binding written in an `if` block is refused

Problem: a write to a `File[T]` binding compiles at a function's top level and is refused inside an
`if` block: "Cannot set 'flags' — only '*Type' variables support '<-'".

```
use File
type Flags(Text)
flags = File[Flags]("./blocked")
@set! = (t Text) -> {
  if t != "" {
    flags <- Flags(t)
  }
}
```

Expect: it compiles in an `if` block too.

Met in `kanban/bv/model/claims.bv` (`reflagged!`, worked around with an early return) on
`t/be-able-to-retitle-a-ticket-file`.

## Fixed by

`a-form-is-refused-in-one-place-and-taken-in-another` (2026-12-29), on `t/every-name-and-call-has-its-type`:
one check, by the write's binding, for every block; `__tests__/services/file.fs.test.js` writes a File in an
`if` block.

## Done (2026-12-30)

On `t/a-write-is-allowed-or-refused-alike-wherever-it-is` (fd89ca689), a test only: no `src` change for
it, as "Fixed by" says (`main` 748ed2e87 compiles it; run on the branch).

The ticket's form compiled on `main` with File's document given (`term Flags(Text)`, `if (t != "")`).
`__tests__/services/file.fs.test.js` wrote an untyped File in an `if` block; the test added is the
ticket's, a `File[Note]`: `__tests__/services/file_update.fs.test.js`, "<- on a File of a type, in
an if block", on js, erlang and rust (the browser lacks `fs`). The write goes out from the block's
arm, `fr: ':set!:@0'`, as the untyped one's does (`:putIn!:@0`).

### Probed

| Shape | the branch, js / erlang / rust |
|---|---|
| `note = File[Note]("./note")`, `if (t != "") { note <- Note(t) }` | compiles; `op: { '$set.': 'y' }, ty: 'Text', to: 'File:1', fr: ':set!:@0'`, then `re: '#<:>'` |
