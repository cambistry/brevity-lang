---
created: 2026-12-17
---
# An actor returned by a function and bound to Text isn't asked

Found reviewing `rust-a-file-read-as-text-in-a-lambda-doesn-t-build` (2026-12-17); the same on
`main` (99522e26).

```brevity
use File
@go = {
  mk = (n Text) -> File("./#{n}")
  f = mk("one.txt")
  t Text = f
  return t
}
```

`$new` goes out and is answered, but no `$as` follows: js and erlang reply the File's address as
Text (`re: '#<File:1>', ty: 'Text'`); rust doesn't build (`E0308`, mismatched types). A File made
in place (`f = File(…)`) and bound the same way is asked, on all three (that ticket).

## Want

- A typed bind of an actor a function returned asks it (`$as`), as one made in place: in a
  handler, a lambda and a class's function.
- A runtime test on every target.
