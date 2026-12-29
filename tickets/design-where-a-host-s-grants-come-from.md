---
created: 2026-11-28
---
# Design: where a host's grants come from

From `notes/board-host-2026-11-27.md`, open question "Grants", and
`notes/files-as-addressed-values-2026-11-25.md` (a literal path hoisted into the manifest as a
grant; a computed path must fall under a declared one).

Today: the thin host (`a-thin-node-host-for-compiled-programs`, `opre/`, done) touches any path it's
asked to. Deferred on 2026-11-28: no security concern while it runs only our own programs.

Expect: an app's own tree, from its root down, is granted by default (decided 2026-11-29,
`notes/file-and-dir-are-host-services-2026-11-29.md`).

Decide: where the host reads grants before the compiler emits a manifest (the host's own list, a
file beside the `.bv`, the command line), and when a path outside the app's tree and them is refused.
