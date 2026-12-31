# A class is never called bare — 2026-12-30

With the user, 2026-12-30 (a design conversation). The decision and its wording are the user's;
"Follows" is worked through and stands unless the user says otherwise. Not implemented.

Bears on:
- `zero-arity-calls-2026-11-06.md`: "a call with no arguments may drop its parens, wherever a call
  can appear". Narrowed: not on an actor, and not on a constructor.
- `a-constructor-is-a-function-returning-an-actor-2026-12-19.md`: its definition of a constructor
  ("anything that returns a new actor is one: a class") is the one this rule uses.
- `an-actor-is-an-addressed-tuple-2026-12-21.md`: "an actor is a function", and a call directly on
  an actor sends the empty op. Both stand; the empty op is never sent bare. The user, here:
  `() -> *{ … }` is not itself an actor, though it behaves like one in a sense. Actors and
  constructors together are what "class" behaviour is.

## The tension

A call with no arguments drops its parens, and the style prefers it. But a class's bare name
already means the class (`C::x`, `k C`, passing it on), so `C` and `C()` differ, where `f` and
`f()` don't.

## Decision (the user)

- **Actors and constructors are never called bare.** A call on either takes its parens, with or
  without arguments. Together they are the class behaviour.

  ```brevity
  Cls = () -> *{ … }
  ctor = () -> Cls()

  Cls()     \ a new actor
  ctor()    \ a new actor
  ctor      \ not a call
  ping      \ a plain function: a call, as before
  ```

- **A constructor is any function that returns a new actor by reference,** possibly several. It
  need not hold the actor literal itself: `ctor` above is one, since it answers an actor that
  didn't exist before the call.
- **The parens are the ceremony of making an actor:** the slight mark required wherever a call
  answers a new one.
- **The rule is by kind, not by spelling.** A name's case decides nothing.

## Why

- **A bare name reads as a value,** and a value is the same thing at each mention. A bare `ctor`
  answering a different actor every time it is written is the surprise; the parens say each
  mention makes one.
- **One rule covers the class and what wraps it.** Without the constructor half, `ctor` would
  construct bare while `Cls` wouldn't, and a wrapper would lose the mark.

## Follows

- **An instance is never called bare either.** `b` is the instance; `b()` sends it the empty op,
  answered only where it has positional clauses.
- **A plain function replying with an actor that already existed** (`current = { held }`) is not a
  constructor, and is called bare.

## Considered and not taken

- **Capitals decide** (a capitalised name is never a bare call; bare `Ping` is `&Ping`). With the
  rule by kind it solves nothing further, and adds a point of confusion of its own. Brevity stays
  agnostic of case. A house style or a lint may still ask it (every constructor and actor
  capitalised), so that the names needing parens are told at sight; that lives outside the
  language.
- **`Box<>`, `Box<1, 2>`.** Too near XML construction; `Box<>` is `<Box>`, and positionals inside
  angle brackets are what `xml-construction-named-only-2026-10-26.md` removed.
- **`*Box(1, 2)`.** Overloads the star; noisy.
- **`Box!`.** The bang is mutation, not instantiation, and a constructor can mutate too: the two
  are separate axes.
- **`new Box`, `Box.new`.** A word where none is needed; `new` names an op that 12-21 made the
  empty one.
- **Dropping parens only where an op is named** (the empty op never elided). It reaches the same
  result for an actor, but makes every held function value need parens as well.

## Open

1. **What a bare constructor name is.** Presumably the class itself, as bare `Cls` is: 12-19 gives
   every constructor a class's standing (`ctor::x`, `k ctor`), so the bare name has a meaning and
   isn't an error.
2. **New on some paths only.** `() -> if (c) cached else Cls()`; a new actor passed through a
   local (`b = Cls(); b.init!; b`); one inside the reply (`(Cls(), Cls())`, a list of them).
   Presumably any path answering a new actor makes the function a constructor.
3. **Newness in the type.** A param holding `ctor`, and `svc.make` across a `use`, must refuse
   the bare call too, so "answers a new actor" has to be in a function's type and in the service
   document, apart from "answers some `Cls`". Whether the star of 12-19's type notation
   (`k (seed Integer) -> *{ … }`) already says "new", and how a function answering an existing
   actor is then typed.
4. **An actor made and not returned** (`warm = { Cls().start!... }`). By the decision's wording
   `warm` is called bare. Whether the ceremony is for the reply only or for any making of an
   actor; the second is a rule about effects, nearer the bang's.
