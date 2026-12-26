# A colon is self; bare is outside self (2026-12-24)

The user, 2026-12-24, from the design questions of `the-lowered-tree-names-each-call-s-kind`.
Supersedes, in `addresses-are-rooted-at-the-file-2026-12-19.md`: the file as the root of every
in-file address ("A colon is mine": `:outerToB`, `:~B:viaA`, `:~Box:1` as paths from the file's
root; "A file's actors share the file's namespace"; "A value passed into an instance keeps its
spelling"), and "A `use` name is the file's own" (`:File`). Settles open items 1 and 3 of
`every-call-is-a-message-2026-12-24.md` (on its ticket's branch).

## Decision

- **`:x` is in self; a lone `:` is self.** Self is the actor whose code it is: a file, a
  singleton, a class, an instance, a port. A function's body, a lambda's and a block are lexical
  scopes inside a self: they hold locals and captures, never addresses, and open no address level.
  A lambda runs in the self it was written in (`function-value-arms-2026-12-23.md` decision 5), so
  its `:…` and bare names mean there what they meant where it was written.
- **Bare is outside self.**
  - **Within a file, a bare name resolves by the source's lexical and shadowing rules,** not by
    the actor hierarchy (who holds an instance, which class it extends). An actor declared beside
    the one it extends (`Lap = Counter ^ (…) -> *{ … }`) or inside it reaches the names around where
    it is written.

    ```brevity
    @fn = { return "file" }
    Box = () -> *{
      @fn = { return "box" }
      @go = { return fn() }      \ the instance's own: to self, op `fn`
    }
    ```

  - **Beyond the file, bare is the parent's point of view.** A `use` target is the parent's
    address: in `use Svc = "./svc"` the alias `Svc` is a lexical name of the file, and the call goes
    `to: "./svc"`. An `fr` the parent supplies (`c`) is the parent's name for the sender. Both are
    in the parent's namespace; there is no conflict between them.
- **An own function's call is to self,** its op the function's path: the same message in a file,
  a singleton, a class or an instance. A function value `#<:fn>` called is that message too.
- **An actor hands out only addresses it owns,** the colon-led ones. A port's adapter refuses a
  bare address going out by its first character (replacing 12-19's "A home name can't cross",
  which needed the compiler to see the value or a translation to fail at run time).

## Open

- What a bare name written in source is on the wire: the name as written, resolved outward at
  each self, or a spelling the compiler settles (lexical resolution is static).
- A value crossing into a self (an address handed in as an arg or a field, an `fr` delivered on):
  how it is named there. One answer is a token per crossing, the port adapter's `relay` at every
  self; another, a token only for an address with no name in the receiver's scope.
- Self on the wire: `to: ":"`, or no `to` at all (the empty string considered).
- `fr` spellings (`from-names-the-sending-scope-2026-11-29.md`) under self-relative addresses.
- Whether a "positional" value generalizes the same way (the user, unexamined).
- What other kinds of self there are.
