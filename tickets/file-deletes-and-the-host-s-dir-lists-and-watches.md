---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/6c6ae5fcbe010bf8c972ec2623072c13fd3edcff
---
# File deletes, and the host's Dir lists and watches

First of three, split from `dir-of-c-is-a-keyed-collection-of-files`. Design:
`notes/dir-names-entries-and-path-2026-12-01.md`. Host side only: opre, no compiler work.

Want, in opre (`opre/dir.mjs` beside `opre/file.mjs`, with its own document):

- **File's `delete!(if:)`:** `"ok"`, or `"conflict"` when the version isn't `if`; an absent file
  is `"ok"`. Its watchers hear `null`.
- **`Dir` `$new(glob)`** replies with the address and `path` (the base, from the app root). The
  base is the glob's longest leading directory with no wildcard; globs are `*` and `**`.
- **`names`:** the keys, sorted, each the path relative to the base. **`path`:** the base.
- **Entries at `Dir:N:[k]`** are the File representatives of `<base>/<k>`: every File message
  sent there reaches that representative. A write creates the directories the key names; a key the
  glob can't match fails. A key holding a colon is quoted with its brackets (`Dir:N:'[a:b]'`).
- **`$sub` on `names`:** the listing now and on every create, delete or rename.
  **`$sub` on the Dir:** `(k, text | null)` for each entry change. Recursive under `**`.
- **One Dir per path,** in any compilation, as for File.

Tested as an opre actor, as `__tests__/opre/files` tests File.
