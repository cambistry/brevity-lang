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

