# A lambda as seen from an instance it's passed to — 2026-12-09

Adds the perspective `lambda-address-2026-11-30.md` lacks. That note gives an instance's lambda
as its actor sees it (`#<:~Box:1:make:@0>`), not the reverse: an actor's lambda passed into an
instance it holds.

## Decision

A lambda's value is its address relative to the actor holding it. Passed into an instance that
actor holds, it's written as the instance sees it, where it crosses in:

| Lambda | From its actor | From an instance it holds | From that instance's instance |
|---|---|---|---|
| An anonymous lambda in `r` | `#<:r:@0>` | `#<..:r:@0>` | `#<..:..:r:@0>` |

- **`..` is the actor that holds the instance:** the one that built it and passed the value in,
  not the one its class is declared in. A class declared at file level and built by another
  class's instance is held by that instance.
- **One `..` a level.** An instance passing on a value it was given adds another.
- **A call through it goes up,** a `..` taken off at each actor, and runs at the lambda's arm in
  the actor whose address it is then, as a call through any value of ours does there.
- **Wherever it crosses in:** a call's arg, a construction's arg, a field of a value passed in
  (at any depth). Each is written as the instance sees it there, where the value crosses.
- **Its holder is fixed when the instance is built.** A lambda the instance keeps and calls
  later, after the call that gave it has returned, or while another actor's call into it waits,
  goes up to the same actor: the one that built the instance, not whoever is calling it now.
- **Back up, a `..` less.** One the instance replies to the actor holding it (`return f`) is
  written as that actor sees it again: `#<..:r:@0>` comes back `#<:r:@0>`, `#<..:..:r:@0>`
  comes back `#<..:r:@0>`.

## Why

- It keeps "a lambda's value is its address relative to its actor" true in every actor that holds
  it: `#<:r:@0>` read in the instance would name an arm of the instance's.
- Declined: an instance sending any relative address it doesn't answer up its chain (an
  instance's `#<:@0>` and its actor's would clash: lambdas are numbered per actor); and every
  in-process address relative to the file actor (it would change "from the instance" in the
  earlier note).
