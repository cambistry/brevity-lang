---
created: 2026-11-29
---
# Evaluate path-derived File addresses

From planning `file-of-c-binds-a-typed-address` (2026-11-29).

Today: (a), decided for now. Making a File sends one `$new` with its path, and the host
replies with the representative's address (`#<File:N>`; `file-should-be-a-host-actor`). `File[C]` adds
the static type `C` to that address, and a Dir's entry is a sub-address of the Dir's own (`Dir:N:[slug]`,
`notes/bracket-access-2026-11-30.md`), built with no message.

`notes/file-views-and-codecs-2026-11-27.md` says a `File[C](…)` binding sends no message. That
was written before File became a host service.

Expect: not decided.

Decide: whether to take (b), an address derived from the path, `File:"/config.json"`, computed with
no message:
- the path must be fixed from the app's root (at compile or run time), or an address passed to an
  actor in another folder names another file;
- who owns path resolution then (today: the host, from the sender's file);
- what the saved `$new` per binding is worth against that;
- what grants would need (`design-where-a-host-s-grants-come-from`).
