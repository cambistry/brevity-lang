---
created: 2026-12-23
---
# Fix: a written `Actor` param is narrowed to the class it's given

From `ty-is-the-one-type-field`'s review (2026-12-23).

Problem: the typer narrows a written `Actor` to the class it's given (src/typing.js, the hints set in
`lambdaReply` and `arg`: `p.typeEnc === undefined || p.typeEnc === 'Actor'`), and since
`ty-is-the-one-type-field` codegen follows it (that ticket's decision 2).

Expect: every slot is typed: a written type is the slot's type, whatever it's given. An untyped
param is a compile error unless its type is inferred from what the function is passed to (an inline
lambda given to `List.map`).

```brevity
Box = (n Integer) -> *{ @who = { return n } }
@pass = {
  bs = [Box(1), Box(2)]
  return List.map(bs, (b Actor) -> b.who())
}
```

Expect: `b` is an `Actor`, and `b.who()` is typed as an `Actor`'s call, with what follows. To treat
it as a `Box`, write `(b Box)`, or `(b as Box)` for a check at run time.

## Work

- The hints apply to an untyped param only; a written `Actor` stays `Actor`.
- An untyped param no callee types is refused where it's written.
- Each generated difference named, as `ty-is-the-one-type-field`'s gate did.

## Closed (2026-12-29)

Merged into `a-bind-or-a-param-carries-a-type-nobody-wrote`.
