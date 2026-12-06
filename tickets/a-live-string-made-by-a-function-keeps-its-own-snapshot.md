---
created: 2026-12-06
---
# A live string made by a function keeps its own snapshot

From review of `a-snapshot-of-a-changing-cell-in-a-live-string` (`2f4bb7d7`), accepted with this
fix.

## The rule

A live string has two kinds of part:

- `#{ expr }` is interpolated once, when the string is made: its text is fixed from then on.
- `{{ expr }}` is live: whoever holds the string hears each change of what it reads.

At the actor's level a string is made once, as the actor starts. In a function it is made at each
call, and each call's string is its own value, with its own fixed text.

## Examples

At the actor's level (works today; unchanged):

```brevity
count *Integer = 1
label = "#{ count } at start, now {{ count }}"
\ label is made here, once: "1 at start, now {{ count }}"

count <- 2
\ label reads "1 at start, now 2"
```

In a function (wanted):

```brevity
count *Integer = 1
greet = () -> "#{ count } then {{ count }}"

a = greet()
\ a is made now: "1 then {{ count }}". a reads "1 then 1"

count <- 2
\ a reads "1 then 2": its fixed part stays 1, its live part follows count

b = greet()
\ b is made now: "2 then {{ count }}". b reads "2 then 2"
\ a still reads "1 then 2": making b doesn't touch a
```

Today, after `b = greet()`, `a` reads "2 then 2": both share one hidden cell holding the fixed
text, and each call overwrites it.

## Fix

Interpolate the `#{ }` parts when the string is made, and keep the result with the string, as a
lambda keeps its captured values per call (`a-lambda-s-captures-are-shared-by-overlapping-calls`).
Only the `{{ }}` parts re-run on a change.

- The hidden `*Text` cells go: making a live string writes nothing, so a function that makes one
  is not a writer and needs no `!`.
- js, erlang and rust.

## Tests

- The function example above, step by step: subscribe to `a`, change `count`, make `b`, change
  `count` again; `a` hears its own fixed part throughout, `b` its own.
- The actor-level example stays as `__tests__/core_types/live_text_snapshots.test.js` has it.
- The current watcher test writes both subscribers' replies into one `seen`, so it can't tell
  `a` from `b`; replace it with one that can.

## Open

How long a made string's address lives once its holder and subscribers are gone, and what reaches
it after that: decide with the fix, in `notes/live-text-holes-2026-12-05.md`.

## Blocked

Waits on the user (2026-12-06): where a made string keeps its fixed text, which decides the
open question of how long it lives.

Each making needs an address of its own (`a`'s replies and `b`'s differ). Options:

1. **The snapshot in the address (leaning).** A made string's address carries its `#{ }` texts as
   a key, as a Dir's entry carries its name: `greet()` with `count` 1 replies `:@3["1"]`, with 2
   `:@3["2"]`. A `$sub` or `$get` to it runs the hole with the key's texts in place of the
   `#{ }`s. Nothing is stored, so making a string writes nothing (no `!`), nothing outlives its
   subscriptions, and the open question goes away: the address is a value, and a `$sub` to it
   lasts until its `$unsub`. Two makings with the same fixed text share an address, and can't be
   told apart anyway: same fixed part, same live part, same text always. On the wire the key is
   the texts escaped as any key is; several `#{ }`s, a list of them.
2. **An instance per making** (`:@3:7`), holding its snapshot as a class instance holds its
   fields. Needs a lifetime: kept for the actor's life (grows with every call), or dropped when
   its last subscriber leaves (but a holder that hasn't subscribed yet then finds nothing).

Done: nothing (no branch). Next, on an answer: the address form on js, erlang and rust (the
hole's `[key]` arm beside a Dir entry's), the hidden `*Text` cells removed, the tests the ticket
lists, and the decision into `notes/live-text-holes-2026-12-05.md`.
