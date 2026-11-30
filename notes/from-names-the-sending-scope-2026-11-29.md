# `from` names the sending scope; a reply flips `from` and `to` — 2026-11-29

Decided (the user). Supersedes the mechanism of `from-names-calling-scope-2026-11-14.md` (a
proposal) and generalises `subscription-from-names-the-cell-2026-11-29.md` (a subscription's
messages name the cell) to every reply. `creator-from-calling-scope-2026-11-26.md` builds element
provenance on this; its open questions about how a receiver reads `from` stay open there.

## Requests

A request's `from` is the address of the scope whose code sent it, relative to the sending actor
and translated by each parent on the way out, as `from` is today.

| Code that sends | `from` |
|---|---|
| An actor's own code (file level, a singleton's block) | the actor: `:` (left out, as today), `:Actor` |
| A function, any visibility | the function: `:template`, `:~helper`, `:#panel` |
| A lambda or closure, `{{ }}` holes and `over` bodies included | the lambda: `:template:@0` |
| A class's constructor, or a function it calls, during construction | the class's protected `new`: `:Class:~new` |
| A subclass's construction, its `super()` and the parent's constructor body included | `:Sub:~new` |
| An instance's function | the function in the instance: `:Class:ID:fn` |
| A class block's function, run for a call to an actor that inherits it | the addressed actor's: `:Q:fn`, not `:P:fn` |

Scopes nest inside an instance by the same rules: `:Class:ID:Actor`, `:Class:ID:Sub:~new`,
`:Class:ID:Sub:ID:fn`.

- **A lambda has its own address.** Synthesized isn't anonymous: a lambda that makes a call and
  waits on its reply needs the reply delivered to it.
- **`#` names go on the wire in `from`.** Replying to a private function isn't calling it.
- **An instance has no ID until its construction completes.** The ID is made by the construction's
  caller when the constructor finishes, so everything that runs during construction sends as
  `:Class:~new`.
- **Forwarding doesn't re-scope:** in `@a = -> #b()`, the calls `#b` makes come from `:#b`.

## Replies

A reply flips `from` and `to`: its `to` is the request's `from`, and its `from` is the request's
`to`.

```js
{ id: '4', op: '$get', to: ':Q:count', from: 'c' }
{ id: '4', re: [5], ty: ['Integer'], to: 'c', from: ':Q:count' }

{ id: '1', op: [[args], '$new'], to: ':Class', from: ':build' }
{ id: '1', re: ['#<:Class:1>'], ty: [':Class'], to: ':build', from: ':Class' }

{ id: 's', op: '@0', to: ':~Box:1:@0', from: 'Scene' }       // a host reading a hole
{ id: 's', re: ['ready'], to: 'Scene', from: ':~Box:1:@0' }
```

A subscription's first value and each update are replies on its `id`, so each says the same.

- **A reply to a scope goes to the actor that holds it,** matched by `id` as today: `:template`,
  `:template:@0`, `:#panel`, `:Class:ID:fn`. A reply to `:Class:~new` goes to the class, which
  keeps the constructions in progress and matches by `id`.
- **`from` is a reply address only.** A receiver never sends a request to it: a request to
  `main:template` would call `template`.

## Why

- A reply reaches the code that waits on it, a lambda or an instance's function included, with
  no renumbering on the way (the file actor renumbers a class's relayed calls today).
- The receiver learns which code asked: the provenance `creator-from-calling-scope` needs.
- A reply says where it came from in the sender's own terms, the address it used.

## Open

- **A layer's callbacks during construction.** A subclass built on a parent in another file
  builds its parent's layer with `super()`: `$new` with `as`, and the layer calls back to the
  instance that built it, by `as`, for its overrides (`opre-extend-and-as-2026-11-20.md`). That is
  a request, to an instance with no ID yet. Leaning: `as` names the construction,
  `:Sub:~new:<id of the $new that started it>`, an address its layer alone may send requests to,
  which the class routes to that construction. The alternative, giving such an instance its ID at
  `super`, breaks "no ID until construction completes".
