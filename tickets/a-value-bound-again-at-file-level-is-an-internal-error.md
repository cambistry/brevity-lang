---
created: 2026-12-18
---
# A value bound again at file level is an internal error

Found settling `a-function-passed-to-another-file-actor-is-refused-unhandled` (2026-12-18), on
`main` (2bfac507):

```brevity
g = 5
fn = () -> g
x = fn()
g = 6
@go = () -> fn()
```

Compiling gives "internal: 'g' was bound with no type". A file-level name bound again is either
the rebinding a body allows (each function seeing the binding it was made after, as in a
handler, where `g = 5`, `fn = () -> g`, `g = 6`, `fn()` replies 5) or refused as a function
bound again is: which, the user's to settle; either way an ordinary error or a working program,
never an internal one.

## Want

- The decision, then: a runtime test on every target, or a compile-error test.
