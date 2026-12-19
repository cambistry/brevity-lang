---
created: 2026-12-19
---
# Transferring an actor into a port

A design question, from `notes/addresses-are-rooted-at-the-file-2026-12-19.md`, Open. A port
singleton (`@P = port { … }`) doesn't fit: a port exists to not be named locally. What could is a
transfer form that severs a declared actor's local meaning as it hands it to an adopter. Whether
that's wanted, and its shape.
