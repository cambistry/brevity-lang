---
created: 2027-01-01
branch: t/fix-a-launched-call-of-a-destructured-op-that-replies-fails-as-no-type
---
# Fix: a launched call of a destructured op that replies fails as "No type for this Identifier"

Found fixing `fix-a-destructured-op-called-in-a-lambda-errors-on-rust`; `main` has it too.

Problem: with `/s`'s document `{ public: { fi: [{ args: ['Integer'], re: ['Integer'], writes: false }] } }`,

```brevity
use :fi = "/s"
@l! = (n Integer) -> {
  fi(n)...
  return 1
}
```

is refused with `No type for this Identifier (line 3)`. The same launch called dotted (`use S = "/s"`,
`S.fi(n)...`) is refused by the rule it breaks: `'S.fi' returns a value; '...' needs a silent 'fi.'`.

Expect: the destructured form is refused by that rule, naming `fi`: `'fi' returns a value; '...' needs a
silent 'fi.'`.
