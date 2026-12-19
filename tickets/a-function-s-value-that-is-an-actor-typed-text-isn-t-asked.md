---
created: 2026-12-18
---
# A function's value that is an actor, typed Text, isn't asked

Follow-up of `an-actor-returned-by-a-function-and-bound-to-text-isn-t-asked`, from its review. On
`main` e3078268 and that branch.

```brevity
use File
open = (n Text) -> File("./#{n}")
rd = (n Text) : Text -> open(n)
@whole = { return rd("one.txt") }
```

`$new` goes out and is answered; no `$as` follows. js: `ex: error`; erlang and rust reply the
File's address as Text (`re: '\#<File:1>', ty: 'Text'`). A typed bind of the same call,
`t Text = open(…)`, is asked (that ticket, `src/as_check.js`: the call bound first, then asked);
a one-expression function's value isn't lowered there (it isn't an `ImplicitReturn` of its
type).

Want: a function's value typed as another kind than the actor it is, asked (`$as`), on every
target; a runtime test beside `services/file_from_a_function.fs.test.js`'s.
