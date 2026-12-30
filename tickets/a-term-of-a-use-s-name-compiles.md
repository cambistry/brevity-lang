---
created: 2026-12-29
after: fix-a-bracket-s-items-mix-commas-and-line-breaks
---
# Fix: a term of a `use`'s name compiles

Left by the review of `a-header-param-typed-by-a-type-its-own-body-declares-compiles` (2026-12-29),
whose decision (the user, 2026-12-19) refuses a `use`'s name bound again by any binding.

Problem: this compiles, on `main` and on `t/the-compiler-refuses-what-doesn-t-fit`:

```brevity
use P = "./p" as { f () -> (Integer) }
term P(Integer)
```

`checkUseShadows` (src/validate.js) looks only at classes and actors.

## Expect

1. **A type declared with a `use`'s name is refused,** a term at any depth included, in the words a class's
   gets: "'P' is bound by 'use' in this file, so it can't be bound or assigned again here".
   Ask what else binds a name the check doesn't see.

Tests: a `front` test of each refusal, in `front/classes/header_types.front.test.js`.

## Blocked

Waits on `fix-a-bracket-s-items-mix-commas-and-line-breaks` (the user, 2026-12-29: its own ticket).
The work is done and committed, `A use's name is bound by nothing else: a term, a class's bind or
cell` (cc2c99de1), the last commit on `t/the-compiler-refuses-what-doesn-t-fit`, rebased on `main` at
ebe62101f, in `.worktrees/the-compiler-refuses-what-doesn-t-fit`. Not pushed: origin's branch holds
children 1–10 as tested on a2e511fa6, and the rebase hasn't passed a full run. What stops it:
`syntax/mutation` at seed 1 draws a comma deleted before a line break in a term's fields, which
compiles to the same tree; per notes/commas-or-line-breaks-2026-12-29.md that's a parser bug, not
an equivalence. Next, once the bug lands: rebase the branch on `main`, then ready it (the two steps
of .claude/commands/parent.md), child 11 to Review.

## Done

1. **A type declared with a `use`'s name is refused:** `checkUseShadows` (src/validate.js) reads
   each of the file's types by the name it's written (`bareName`), a class's term included, against
   a source's name and each member destructured from it (`use (:f) = …`).
   What else binds a name the check didn't see: a class's bind (`p = 3`) and cell (`p *Integer =
   0`) compiled; the file's `use` names are now held against every actor's binds, not the file's
   alone (`validateOneActor`). A param, a body's bind and a class's param were already refused. A
   function `@p` beside `use p` stands: `@p` and `p` are two names (`p()` is refused there).

Tests: `front/classes/header_types.front.test.js`, two new cases (a term at the file's level, in a
class and of a destructured member; a class's bind and cell). Front 5881, js 5086, green.
Rebased on `main` at 278a7effa, the mutation corpus shifted (seed 1) to a comma deleted before a
line break in a term's fields: the same tree, on `main` too. A bracket's items take commas or line
breaks, never both (notes/commas-or-line-breaks-2026-12-29.md), so it's a parser bug, not an
equivalence: `fix-a-bracket-s-items-mix-commas-and-line-breaks`, which this waits on.

### Probed

| Shape | Before | Now |
|---|---|---|
| `use P = …` + `term P(Integer)` | compiles | refused |
| `use P = …` + a class's `term P(Integer)` | compiles | refused |
| `use (:f) = …` + `term f(Integer)` | compiles | refused |
| `use p = …` + a class's `p = 3` | compiles | refused |
| `use p = …` + a class's `p *Integer = 0` | compiles | refused |
| `use (:f) = …` + a class's `f = 3` | compiles | refused |
| `use p = …` + a class's or the file's `@p = …` | compiles | compiles (another name) |
| `use p = …` + `Box = (p Integer) -> …`, `@go = (p Integer) -> p` | refused | refused |
| `use p = …` + a body's `p = 2` | refused | refused |
