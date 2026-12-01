---
created: 2026-11-29
---
# Decide the name of a folder's root actor

From `a-use-path-names-an-actor-not-its-file` (2026-11-29): `use Lib = "./lib"` names the
folder's root actor by a fixed name, `main` for now. Revisit the name.

Options considered:
- A fixed name: `main` (chosen for now), `index`, `mod` (`main.go`, `index.js`, `mod.rs`,
  `__init__.py`).
- The folder's own name, `lib/lib`: a meaningful name in editors and errors, but not a fixed
  convention.
- A manifest naming it (`package.json`'s `"main"`): configuration where a convention would do.
