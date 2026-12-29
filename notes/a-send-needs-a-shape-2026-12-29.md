# A send needs a shape (2026-12-29)

Supersedes `every-name-is-typed-2026-12-08.md`, "Where a call's value comes from": "to an actor of
no class known here, or a value of `Anything`, `Anything`". Narrows
`every-call-is-a-message-2026-12-24.md` point 3: a construction sent to "a value typed `Actor`".
Settles the question on `a-reply-held-whole-is-typed-by-what-its-source-says` (its options a/b/c).

## Decision (the user)

1. **No message without a shape to send to.** A send is a compile error unless the receiver's type
   gives its ops: declared here, from a service doc, or coerced. Whether a call is valid is then
   known statically.

   ```brevity
   a Actor = @Box()
   a.who()                 \ compile error: Actor has no shape
   (a as @Box).who()       \ coerced: valid, typed by @Box
   x = y as { fetch () -> "payload" }
   b = x.fetch             \ b typed by the shape
   ```

   A coercion is a claim the runtime checks as it can: where the actor doesn't answer, it fails
   there.
2. **`Anything` is not `Actor`.** `Anything` is the union of every type, by-value atoms and terms
   included. `Actor` is one of them: an addressed actor whose class isn't known here. Neither has
   a shape, so neither takes a send; each holds, passes and compares as it does today.
3. **Construction is a send, and takes the rule.** `k(args)` sends the empty op to the actor `k`
   holds (`an-actor-is-an-addressed-tuple-2026-12-21.md`), and not every actor answers it (a
   singleton has no constructor clauses). So `k Actor = …; k(8)` is refused, and
   `(k as @N)(8)` is an `@N`.

## Consequences

- **Every reply is typed by its source's shape.** A shape replying `Anything` gives one `Anything`
  (the ticket's 2026-12-23 decision); nothing writes a run of slots for a reply, held whole or not.
  A reply with no type is unreachable: the send it comes from is refused first.
- A value that arrives as an address (an op's arg typed `Anything`, `'#<ext>'`) is sent to only
  after a coercion.

## Open

- Whether `as` takes a class as the shape (`a as @Box`), as it takes a shape literal
  (`inner as { @double (n: Integer) -> (result: Integer) }`, `classes/wrapped.test.js`) and a
  value type (`(x as Integer)`). No test coerces an actor to a class yet.
