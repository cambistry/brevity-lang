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

