---
created: 2026-11-28
---
# Design: what a function type promises of a list bound to it

Open questions from 2026-11-28, put off: none blocks current work once
`an-empty-clause-list-keeps-its-declared-type` lands.

Expect: not decided; the questions are below.

## Where it came from

Today (2026-11-28): the mutation test (seed 1) found a mutant of
`__tests__/functions/clause_lists.test.js`, "the empty clause list", that compiles, on `main` too:

```brevity
shape (Integer) -> (Text Text) = []
shape << (n Integer) -> "n"
```

The parser lowers a function-typed bind of `[]` or `Function()` to a bare empty function and
drops the annotation (`parseTypedAssign`, `src/parser.js`), so any type compiles there.

## What's settled already

`notes/pipe-and-clause-lists-settled-2026-11-26.md`, "`Function()` and `[]`": both are the empty
clause list; `[]` takes its type from its annotation, so `Shape (Integer) -> Text = []` is the
same callable value as `Function()`. A function is a list of clauses
(`notes/clause-lists-2026-11-25.md`).

## The questions

1. **Can an empty list be bound to a function type?** `[]` is a List, and a function type isn't
   a List type. A list is a function, the overload of the functions it holds, but an empty one
   holds no function that matches the type.
2. **What a function type promises of a list.** Two readings:
   - *Coverage:* some clause answers each call the type allows. Then `[]` doesn't match, and nor
     does `Function()` (the same empty list), so `f T = Function()` then `f << …` fails at the
     bind; building a function by appending needs another form.
   - *Each element fits:* every clause takes what the type takes and gives what it gives. An
     empty list fits vacuously; a call no clause answers is `unhandled`, as it already is: a
     guard declines with `unhandled`, an empty `Function()` called is unhandled
     (`overload.test.js:409`), a clause list with no match is unhandled
     (`clause_lists.test.js:103`).
   Leaning, not decided: each element fits, the model the runtime already has.
3. **Do a typed `[]` and `Function()` both stay?**
4. **May a field take a type's name?** `(Text Text)` reads as one field `Text` of type `Text`,
   and `type P(Text: Integer)` is accepted today. A param or local can't ("Param 'Text' has the name
   of a type in scope — a type name is reserved").

## Not in question

Checking each `<<` clause against the declared type holds under either reading:
`an-empty-clause-list-keeps-its-declared-type`.
