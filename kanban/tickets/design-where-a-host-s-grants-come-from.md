---
created: 2026-11-28
---
# Design: where a host's grants come from

From `notes/board-host-2026-11-27.md`, open question "Grants", and
`notes/files-as-addressed-values-2026-11-25.md` (a literal path hoisted into the manifest as a
grant; a computed path must fall under a declared one).

Today: the thin host (`a-thin-node-host-for-compiled-programs`, in `oprehost/`) touches any path
it's asked to. Deferred on 2026-11-28: no security concern while it runs only our own programs.

Decide: where the host reads grants before the compiler emits a manifest (the host's own list, a
file beside the `.bv`, the command line), and when a path outside them is refused.
