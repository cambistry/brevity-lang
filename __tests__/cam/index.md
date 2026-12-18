# Plover / Interop

LLM orientation: this directory documents tested Plover boundary behavior. Prefer these tests when writing about cross-actor calls, remote dependencies, actor construction, callback flow, and outgoing wire messages.

## Current Tested Model

- Dependencies are declared with `use`: `use Remote = "Remote"`.
- A `use` binds a path or name to a local alias: `use R = "Remote"`.
- A dependency's types come from its service document. An inline claim, `use Remote = "Remote" as { … }`, stands in for one in tests.
- Calls to dependency aliases send Plover messages to the dependency's source address ([`dependency_address.test.js`](dependency_address.test.js)).
- Replying calls suspend the current continuation until a matching `re` arrives.
- Silent calls end in `...` and do not produce a value.
- Source form for a remote actor binding: `view = *Name(...)`. Construction calls the remote class — a `$new` message is sent to the dependency address; the reply carries the actor's address.

## Important Tests

- [`external_send.test.js`](external_send.test.js): a dot call to a declared dependency sends an outgoing Plover message, then resumes on reply.
- [`interop.test.js`](interop.test.js): request/reply, silent cross-actor calls, three-actor chains, and callbacks.
- [`protected_labels.test.js`](protected_labels.test.js): a protected label on the wire takes a leading `~` (`~val`, `~double`); `$set` to `:~val` is answered from inside only, and `$set` to a token that isn't a cell answers unhandled.
- [`remote_instance.test.js`](remote_instance.test.js): `*Name(...)` sends `$new`; the returned `#<Type:id>` address (`#<./thing:9>`) is used for later method calls on the actor.

## Boundaries

- Do not describe remote interop as a separate RPC subsystem.
- Do not imply discovery, cluster routing, or transport security are solved by these language tests.

## Documents

- [Remote Interop](interop.md)
- [Remote Actors](remote_instance.md)
