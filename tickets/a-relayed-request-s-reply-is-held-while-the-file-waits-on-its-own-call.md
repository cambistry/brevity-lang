---
created: 2026-12-21
blocked: design
---
# Fix: a `use` name's relay holds a reply while the file waits, and orphans a repeated `$sub`

Found probing `a-sub-to-a-use-name-relays-only-its-first-reply` (2026-12-21).

Problem: on `main` (af01473c2) and that branch alike, erlang and rust hold the reply; js is right.

```brevity
use Svc = "./svc" as { n () -> (Integer) }
@own = () : Integer -> Svc.n()
```

```
> { id: 'a', op: 'n', to: ':Svc', fr: 'c' }     < { id: '1', op: 'n', to: './svc', fr: ':' }
> { id: 'b', op: 'own', fr: 'c' }               < { id: '2', op: 'n', to: './svc', fr: ':own' }
> { id: '1', re: 5, to: ':', fr: './svc' }      js: < { id: 'a', re: 5, to: 'c', fr: ':Svc' }
                                                erlang, rust: nothing, while '2' is awaited
```

The same wrong hold for a relayed `$sub`'s (or `$sub.`'s) first reply. A relayed subscription's later
replies go back as they come on that branch: only the first, which the relay's request awaits,
is held.

Expect: a relayed request's reply goes back as it comes, while the file waits on another, on every
target; a test beside `__tests__/cam/use_names.test.js`.

## From `a-second-sub-of-one-id-to-and-sender-by-a-use-name-orphans-the-first` (merged 2026-12-29)

_Fix: a second `$sub` of one id, `to` and sender by a `use` name orphans the first_

Follow-up of `a-sub-to-a-use-name-relays-only-its-first-reply` (its review, 2026-12-21).

Problem: on that branch, every target:

```
{ id: 'a', op: '$sub', to: ':Svc:n', fr: 'c' }   out as id '1'
{ id: 'a', op: '$sub', to: ':Svc:n', fr: 'c' }   out as id '2'
{ id: 'a', op: '$unsub', to: ':Svc:n', fr: 'c' } ends '2' only
{ id: '1', re: 7, … }                             back as { id: 'a', re: 7, to: 'c' }, no fr, for ever
```

The relay keeps its open subscriptions by caller, id and `to`; the second overwrites the first's
key, and the first relays on with no key to end it.

Expect: no relay is left that nothing can end. How a repeated `$sub` is answered is not decided.

Decide: a second `$sub` of the same id, `to` and sender closes the earlier relay (its `$unsub`
sent, it forgotten), is refused, or both stay open and one `$unsub` ends both. It's the wire's
rule, not the relay's alone: what a direct `$sub` repeated under one id does on each target is
the place to start. Then on every target, a test beside `__tests__/cam/use_names.test.js`.

## Merged from

- `a-second-sub-of-one-id-to-and-sender-by-a-use-name-orphans-the-first`

Each holds its own history. Title before the merge: _Fix: a relayed request's reply is held while the file waits on its own call_.

## Blocked

The held reply needs no decision; a repeated `$sub` does, and the notes leave it open
(notes/peers-and-types-2026-12-07.md lists "the re-sent `$sub` after a link heals: the same id …
or a new one" as open). A direct `$sub` repeated under one id, `to` and sender is registered twice
on rust (`cell_subs` pushes it again, no match on the key); the others are unprobed.

Options for a second `$sub` of one id, `to` and sender, direct or relayed alike:

- **A. It replaces the first** (my lean): the earlier is ended (a relay sends its `$unsub`) and
  the second answers, with its first value. A re-send after a link heals is then harmless: the
  subscriber holds one subscription per id, as it holds one reply per id for a call.
- **B. It's refused:** an error reply under that id; the first stays. A heal's re-send must then
  `$unsub` first, or pick a new id.
- **C. Both stay open; one `$unsub` ends both.** Each write answers twice under one id, which a
  subscriber can't tell apart.

With A or B decided, the fix and its test (beside `__tests__/cam/use_names.test.js`, every
target) cover both the held reply and the repeated `$sub`.
