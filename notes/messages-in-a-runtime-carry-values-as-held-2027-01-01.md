# Messages inside one runtime carry values as the program holds them — 2027-01-01

With the user, 2027-01-01. The decisions are the user's; "Follows" is worked through and stands
unless the user says otherwise. Not implemented.

Bears on:
- `local-calls-go-direct-2026-12-31.md`: a direct call is no message at all. This note is about
  the messages that stay messages inside one runtime: to another actor there, through a function
  value whose target isn't known as it compiles, a subscription's replay. Its decision 2 (what the
  callee reads of Wire, passed, and only that) is the rule applied to the whole message here.
- `typed-tree-values-held-2026-12-15.md`: an actor held by its address (js `BvAddr`, erlang
  `{bv_dyn, A, T}`, rust `Value::Actor`). Inside one runtime it is held as the actor itself.
- `wire-text-and-addresses-2026-11-27.md`: Text escaped on the wire (`\#<`, `\\`) so it isn't
  read as an address. Inside one runtime no address is a string, so no Text is escaped.

## Where it stands (js, read from the code)

- A message to the actor itself (`#selfSend`) is built as the wire's: its args' tags computed
  (`BvObject.argsTy`, `_bv_call_op`), each Text arg escaped (`_bv_text_esc`), read back by its tag
  and unescaped and NFC'd at the arm; its reply tagged (`_bv_reply_of`) and walked again by tag
  as it's received (`_bv_message_map` → `_bvByTag`). Scalars pass as the same JS values (a BigInt,
  a `BvDecimal`, a `Uint8Array`); the walks change nothing but the Text.
- A message to another actor (`#send`) has its args in wire form (`_bv_out_args`): a List's cells
  an array, a Map its sorted entries, a tuple or typed value its wire form; the receiver builds
  them back. A reply to another actor likewise (`_wire`). The page's router (`runtime.js`
  `route`) finds the receiver by its address and rewrites every address and tag into its frame
  (`rewriteAddressStrings`, `rewriteTyTags`).
- The web board's reload (2027-01-01): 319,000 messages, all but about 8,000 to the actor itself;
  about 60% of its 14 s in building, walking and reading them.
- rust builds each message as a `serde_json::Value` tree, a held actor called by its handle
  (`<class>/<id>`, `child_dispatch`) or by its address. erlang sends terms to a pid
  (`Pid ! {bv_dispatch, …}`), copied by the VM as any Erlang message is.

## Decision (the user)

1. **Still a message.** A send by reference is queued on its receiver and runs in the
   receiver's own turn, as a send by address does: order and turns are as they are.
2. **An actor that's gone replies as it does by address,** from the same address, now bad: the
   same reply, the same `fr`, as if the message had been sent by that address.
3. **`==` on actors is identity.** An actor has one address, and must.
4. **A Text used to address an actor in a payload travels as Text** in the message (the user:
   "probably"), resolved where it's read as an address, as today.
5. **The front end decides whether each address is native or Wire/Text;** codegen decides how
   each is held and sent (notes/codegen-decides-nothing-2026-12-22.md).

## Follows

- **A value inside the runtime is as the program holds it.** An actor or a function value is a
  reference (the actor, or its arm and captures), a List its cells, a Map itself (a shared one is
  copied before it's written: src/in_place_writes.js), a typed value itself. No tag is computed and
  no value walked for a message that doesn't leave the runtime, but where the callee reads Wire,
  and then only the fields it reads.
- **A reference keeps its address,** for decision 2: the actor gone, a send to it is answered from
  that address. It's written out only where it's read as one: the value leaves the runtime, it's
  shown as Text, a callee reads it as a Wire field (`(:fr)`). The reader's frame gives its
  spelling (`#<:x>` under it), as a send by address would.
- **The edge encodes.** A message that leaves the runtime (the binding's post, to another process
  or the network) is built in wire form there, once: addresses written out, Text escaped, Blobs in
  base64, values tagged.
- **A message from outside can't pass for one from inside.** What marks a message's values as
  held rather than wire is set where the message is made, inside the runtime; one that arrives
  from outside (`receive`, `_bv_op_in`) never carries it.

## Open

- Whether rust's messages between its actors can skip their JSON tree, and what erlang's pids
  change: each target's port is looked at before it's built.
- Which sites decision 4 covers: a Text that is an address's spelling where the program writes it
  (an op sent to an address built from Text), and a Text slot whose value is read as an address.
