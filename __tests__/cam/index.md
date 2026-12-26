# Wire / Interop

LLM orientation: this directory documents tested Wire boundary behavior. Prefer these tests when writing about cross-actor calls, remote dependencies, actor construction, callback flow, and outgoing wire messages.

## Current Tested Model

- Dependencies are declared with `use`: `use Remote = "Remote"`.
- A `use` binds a path or name to a local alias: `use R = "Remote"`.
- A dependency's types come from its service document. An inline claim, `use Remote = "Remote" as { … }`, stands in for one in tests.
- Calls to dependency aliases send Wire messages to the dependency's source address ([`dependency_address.test.js`](dependency_address.test.js)).
- Replying calls suspend the current continuation until a matching `re` arrives.
- Silent calls end in `...` and do not produce a value.
- Source form for a remote actor binding: `view = *Name(...)`. Construction calls the remote class — a `$new` message is sent to the dependency address; the reply carries the actor's address.

## Important Tests

- [`external_send.test.js`](external_send.test.js): a dot call to a declared dependency sends an outgoing Wire message, then resumes on reply.
- [`interop.test.js`](interop.test.js): request/reply, silent cross-actor calls, three-actor chains, and callbacks.
- [`protected_labels.test.js`](protected_labels.test.js): a protected label on the wire takes a leading `~` (`~val`, `~double`); `$set` to `:~val` is answered from inside only, and `$set` to a token that isn't a cell answers unhandled.
- [`remote_instance.test.js`](remote_instance.test.js): `*Name(...)` sends `$new`; the returned address (`./thing:9`) is used for later method calls on the actor.

## Boundaries

- Do not describe remote interop as a separate RPC subsystem.
- Do not imply discovery, cluster routing, or transport security are solved by these language tests.

## Test Files

Also tested here, each file by its first `describe`:

- [`address_replies.test.js`](address_replies.test.js): replies that carry an address
- [`address_translation.test.js`](address_translation.test.js): child to parent
- [`bare_address_fields.test.js`](bare_address_fields.test.js): bracketed address fields are rejected
- [`entry_address.test.js`](entry_address.test.js): an entry of an actor reached by its address
- [`instance_function_values.test.js`](instance_function_values.test.js): an instance's function value replied out of the file
- [`members_table.test.js`](members_table.test.js): a * cell
- [`one_slot_inside.test.js`](one_slot_inside.test.js): a one-slot tuple inside a program
- [`one_slot_tuple.test.js`](one_slot_tuple.test.js): a one-slot tuple travels as its value
- [`payload_shape.test.js`](payload_shape.test.js): payload shape — named-only args are {k: v}
- [`reply_from.test.js`](reply_from.test.js): a reply comes from where its request went
- [`reply_to_scope.test.js`](reply_to_scope.test.js): a reply addressed to a scope of the file actor
- [`request_from.test.js`](request_from.test.js): a request is sent from its scope
- [`request_from_class.test.js`](request_from_class.test.js): a class's request is sent from its construction or its instance
- [`rooted_addresses.test.js`](rooted_addresses.test.js): an in-file request is from its root path
- [`text_escape.test.js`](text_escape.test.js): Text on the wire
- [`use_names.test.js`](use_names.test.js): a request to a `use` name of the file
- [`wire_tokens.test.js`](wire_tokens.test.js): split and join

## Documents

- [Remote Interop](interop.md)
- [Remote Actors](remote_instance.md)
