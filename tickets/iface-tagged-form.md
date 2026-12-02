---
created: 2026-12-02
---
# `%iface`: an embedded interface as a type

From `notes/opre-tagged-forms-2026-11-24.md`: `['%iface', { public: … }]` is a service document's
node as a value, giving an inline interface `{ … }` an encoding.

Today: an inline interface in a published signature is a compile error, and the note keeps it one
until something needs it.

Want: when something does, an inline interface in a published signature encodes as `%iface`.
