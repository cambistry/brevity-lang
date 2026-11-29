---
created: 2026-11-29
---
# A `use` path should name an actor, not its file: no extension, and a folder is addressable

From the discussion of `a-thin-node-host-for-compiled-programs` (2026-11-29).

Today: a file dependency carries its extension, `use Svc = "svc.bv"`. The path is the actor's
address, so it shows up on the wire: a type's authority and a class's maker are `svc.bv:Point`
and `svc.bv:C`. The compiler never resolves files; whoever compiles supplies each remote's
interface under the path (`remotes`).

Want:
- **No extension.** `use Process = "./process"` names the one actor called `process` beside the
  file, whatever it is written in: `process.bv`, `process.mjs`, later others. Who uses an actor
  sends it messages; its language is its own business, so reimplementing it doesn't touch its
  callers. Two candidates is an error.
- **A folder is addressable.** `use Lib = "./lib"` names the folder's root actor, by a
  convention for which file in a folder is its root. A file and a folder of the same name is an
  error.
- **The address follows the spelling.** `svc:Point`, `svc:C`, in every target's tags and
  runtime.
- **One spelling.** `"svc.bv"` is not a second way to write it.

Scope:
- `src/`: the example strings in errors (`'use Svc = "svc.bv"'`, the `fileName` hint). The
  compiler treats the path as opaque, so no resolution logic changes.
- Tests: 53 files write a `.bv` use path; 130 asserted addresses like `svc.bv:Point` in 23 files;
  10 key `remotes` by `'x.bv'`; `__tests__/helpers.js` documents `fileName: 'c.bv'`.
- Docs: 46 Markdown files mention `.bv` paths. Notes stay as written.
- Hosts that resolve files take the rule: opre (`a-thin-node-host-for-compiled-programs`) and
  Tensile (a separate repo; it breaks on extensionless paths until it learns the rule).

Open:
- The convention for a folder's root actor (a fixed name such as `main`, the folder's own name,
  or a manifest).
- Whether a relative path is written `"./process"` or `"process"`, given that a bare name such as
  `"Remote"` is today a service address filled from `remotes`, not a file.

## Decisions (2026-11-29)

- **A relative file is written `./name` or `../name`,** relative to the file that uses it, as a
  script's relative path is. A bare name (`"svc"`, `"Remote"`) and a `/…` path stay service
  addresses, filled from `remotes`.
- **A folder's root actor is `main`:** `use Lib = "./lib"` names `lib/main`. A fixed name, by
  convention; to revisit (`decide-the-name-of-a-folder-s-root-actor`).
