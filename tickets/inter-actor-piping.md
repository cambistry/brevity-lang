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

## Blocked

Waits on the user: the source form of "instantiate and adopt", a property of the call.

- **Leaning:** a suffix glued to the class name before the parens, in `!`'s slot: `^` (Brevity's
  "parent"). `c = Svc.Counter^(5)` adopts; `Svc.Widget!^(2)` combines with `!`. The address comes
  from the binding, as a lambda's in a cell does: `:g:c`.
- **Catch:** bare `Box^` already means a subclass with no changes; the rule would be `Name^(`
  glued is the adopting call.
- **Also open:** an adopted instance not bound to a name (a numbered slot, or a name required);
  whether a class allows adoption by default or declares it (leaning: declares it); the wire form
  (leaning: `$own`, its reply carrying the port, `$new` unchanged).

- **The user, 2026-12-18:** perhaps it's defined in the constructor's declaration, not at the call.
  It joins permission and request: the class's parent passes the port, so the declaration was
  where permission lived anyway. Cost: the call no longer shows the change of mediation. `!`'s
  precedent answers it: declared on the constructor and kept at the call (`W!()`), so the marker
  could be declared once and echoed at each call. A class of the constructing file's own is
  unaffected (it's the parent already). To pick: declared alone, or declared and echoed.

- **The user, 2026-12-18:** `() -> actor {}` (upcoming syntax: the constructor answers an actor's
  address) beside `() -> port {}` (it answers a port). The word after `->` declares what
  construction hands out, so the declaration carries both permission and kind, and the binding's
  type (`Port`) shows the change of mediation without a call-site marker. Raised: a port is moved,
  not copied (passing it on re-adopts; the sender loses it), the first value of a type that can't
  be copied; a `port` class built in its own file gives a direct, confined link (a real meaning,
  not a no-op).

Done: the design above, in discussion. Next: settle the form, then write the note and file the
build tickets.
