---
created: 2026-12-17
---
# Investigate: Inter-actor sockets

Something I had implemented back in the old CAM days.

When a constructor built a child for a client call, it didn't return its address. It returned a socket connection with the child.

This enabled a parent to communicate with the instance directly, rather than through the actor tree.

Q: How would this look in Brevity? It is the default behavior?
Q: Is this supportable across all target languages? If not, does it matter?
Q: Can this work interprocess?

This suggests a Socket primitive. Worth digging into old CAM/Spiel code to see how this was done in JS, at least.

--

Some code from a project long ago. This is how I implemented this idea in JS.

--

import {lg} from "/_lg";

const buildConstructor = (fn) =>
  function(message) {
    this.instances = this.instances || [];
    if (message.$ === "CAM::Instance?") {
      const instance = new Instance(message, this.post);
      instance.behavior = fn;
      this.instances.push(instance);
    }
  };

class Instance {
  constructor(instanceRequest, post, bindAttrs = {}) {
    const {from, name, props} = instanceRequest;
    const {port1: parentPort, port2: instancePort} = new MessageChannel();
    post({$: "CAM::Instance", to: from, transfer: parentPort});

    this.port = instancePort;
    this.post = post;

    this.binding = {
      ...bindAttrs,
      name,
      path: from,
      props,
      post: (msg) => instancePort.postMessage(msg, msg.transfer ? [msg.transfer].flat() : undefined)
    };

    this.behavior = this._noFunction;
    this.port.onmessage = (e) => this._behavior(e.data);
  }

  set behavior(fn) {
    this._behavior = fn.bind(this.binding);
  }

  _noFunction() {
    throw(`Receiving function not set for ${this.path}`);
  }
}

export {Instance, buildConstructor};


## Decisions so far (2026-12-18, design discussion)

- **A port and an address are different things.** A port is unnamed, held, passed in a message
  (Spiel's `MessagePort` by `transfer`); an address is a name the tree resolves. A parent makes a
  port addressable by naming it (`notes/messaging-a-host-is-joining-2026-12-18.md`).
- **A direct connection is explicit, never inferred by a runtime.** It cuts the levels between its
  ends out of mediation: translation can be precomputed from the two ends' positions, filtering
  (policy) can't. Its setup travels the path it will bypass, so each level forwards it, refuses
  it, or substitutes itself.
- **An instance may be relocated in the address tree (adopted),** with its parent's permission,
  since the parent passes the port. It has one parent, the adopter, which mediates all its tree
  traffic; it messages its class singleton through the tree. Nothing requires an instance's
  address to sit in its singleton's namespace.
- **It still runs where it was allocated:** its closures reach its home scope locally. So an
  adopter trusts the class it adopts from; adoption confines tree traffic, not the class's own
  private access.
- Consequences to settle in building: lexical references bound in-process, never by a relative
  tree address; relocation at construction (the address published to the requester alone), not
  of an instance already published; construction replies in flight to the old address drained or
  forwarded.

## Decided (2026-12-19, the user)

- **The provider opts in on the constructor:** `@ctor = (args) -> port { body }`. The call is
  unchanged; the service doc marks it a port constructor.
- **Addresses are rooted at the file, and `::` is a name according to my parent:** a ported
  instance is the root of its own namespace under its adopter, as a file is under its host.
  `notes/addresses-are-rooted-at-the-file-2026-12-19.md`.
- Built by `a-port-actor`, then `a-port-constructor` (Queued), after the four addressing fix-ups in Queued:
  `an-in-file-request-s-fr-is-rooted-at-the-file`, `a-use-name-is-the-file-s-own-in-an-address`,
  `an-address-from-beyond-a-file-leads-with-double-colon`,
  `an-inner-actor-names-the-actor-around-it-by-its-root-path`. Also filed:
  `a-request-s-fr-binding-is-nullable` (Inbox).
- Still open (in the note): the `@` spelling on the wire; how a message from the adopter's body
  reads to the instance.
