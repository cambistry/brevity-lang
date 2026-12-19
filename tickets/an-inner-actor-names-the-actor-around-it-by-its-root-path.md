---
created: 2026-12-19
---
# An inner actor names the actor around it by its root path

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "`..` is the file system's". After `an-in-file-request-s-fr-is-rooted-at-the-file`.

An instance sees a function value of the actor around it as `&..:r:@0`
(`lambda-address-from-an-instance-2026-12-09.md`; erlang and rust `bv_fn_down_`/`bv_fn_up_`,
js's own forms). Under a file-rooted namespace that actor is named by its path from the file's
root, and `..` in an address is reserved for the file system.

## Work

- A function value crossing into an instance, or back out, keeps its root path: `&~Box:1:make:@0`
  is the same on both sides of the boundary, never rewritten with `..`.
- `..` in an address is an error, as a path's token alone (`../lib/x` as a `use` path stays).
- Every test and fixture writing `..:` in an address follows.

Test (js, erlang, rust, browser): the cases of `lambda-address-from-an-instance-2026-12-09.md`, an
actor's lambda passed into an instance it holds and called back, two levels deep.
