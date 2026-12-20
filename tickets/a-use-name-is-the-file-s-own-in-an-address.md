---
created: 2026-12-19
---
# A `use` name is the file's own in an address

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "A `use` name is the file's own".

`use File` is `:File` in the file (`to: ":File:2:read"`), and its reply comes back
`fr: ":File:2:read"`. `use A = "./a"` likewise: `:A`. Today the file sends to the host's name
(`File:2:read`), the host sets a service reply's `fr` to the `to` it was sent (opre/host.mjs,
command.mjs, dir.mjs), and a sibling file's reply carries its path (`/model/a.bv`).

It matters for ports: a port's `use` is resolved from its home, and a bare name inside a port
means its adopter's.

## Order

2 of 5 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-constructor` → `a-port-actor`).

- **Depends on** `an-in-file-request-s-fr-is-rooted-at-the-file`: `:Name` is that rule's spelling
  of a name in the file.
- **Blocks** `a-port-constructor`: a ported instance's `use` must stay its own.

## Work

- The `use` binding translates both ways: `:Name…` to the parent's name going out, the parent's
  back to `:Name…` coming in. For a service (`use File`, `use Command`, `use Dir`) and a file
  (`use A = "./a"`).
- A request from a `use`d file that this file didn't make arrives by its path
  (`/model/a.bv:go`): two spellings of one actor, by design.

Test (opre, every target): a service's reply and a sibling file's reply each read as `:Name`
through `(:fr)`, and a call through a handle (`:File:2:read`) routed out and back.

## Blocked

On a question (2026-12-19). Nothing is built: the branch `t/a-use-name-is-the-file-s-own-in-an-address`
is `main`.

The test asks that "a service's reply and a sibling file's reply each read as `:Name` through
`(:fr)`". `(:fr)` binds a field of a function's *request*; no form reads a reply's `fr`
(`__tests__/functions/request_from.test.js`). And the note keeps a sibling's unasked request at
its path (`/model/a.bv:go`). So what a program can see of a `use` name's translation is unclear:
every wire message is the same either way, since the binding translates back going out.

What can read `:Name` in the file:

1. **Replies only.** A reply's `fr` and each address in it (a File handle `#<File:2>`, a
   dependency class's instance, a reply's `:T` tags) are `:File:2`, `:Svc:Counter:1` inside the
   file; nothing a program reads changes. Tested by a handle replied out and called back (`to:
   "File:2:read"`, unchanged on the wire), with no `(:fr)` case.
2. **Replies, and a dependency's calls back through a value we handed it** (leaning). A lambda
   or private function of ours that `File`, `Svc` or `./a` calls reads `(:fr)` as `:File…`,
   `:A:go`; a request it sends unasked, to a public function, keeps its path (`/model/a.bv:go`),
   as the note says. The test's `(:fr)` case is the callback.
3. **Every request from a `use`d actor reads `:Name…`,** asked or not. Contrary to the note's
   "two spellings, by design".

Next: the answer into this ticket as a decision, then the binding's translation on js, erlang,
rust and the opre host, tested as the answer says.
