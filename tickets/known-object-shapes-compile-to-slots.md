---
created: 2026-12-02
---
# A known Object shape should compile to slots, with no container

Fourth of the Object model's tickets (`notes/object-model-2026-12-02.md`). After
`an-object-is-unpacked-by-its-shape-or-ty` and `object-put-and-get-take-a-computed-key`.

Today: every local call, destructure and lambda passed to a List function packs an Object and
unpacks it (`BvObject.pack` and `BvObject.one`: 66 and 41 sites in the generators, the List
preamble's callbacks among them). An Object is a container wherever it appears.

Want:
- A value whose shape is known (a call's arguments, a reply of known shape, a declared type, an
  anonymous shape) is passed and read as its values: no container is built.
- An open `Object` is a container, as today.
- Where the type widens (a shaped value passed or stored as `Object`), slots become a container.
  Where it narrows (a destructure, a typed param, `as`), the container is checked and becomes
  slots.
- Nothing branches on the representation at runtime: each site's type says which it has.

Find first: how many pack/unpack sites have a known shape, and a measurement of a call's cost
before and after on each target (a small benchmark of local calls and destructures).

Done when: no site with a known shape builds a container on js, erlang or rust, the measurement
is recorded in the ticket, and the full suite is green.
