---
created: 2026-12-15
---
# Erlang: two apps in one host share a root module

`start([appOf('app', …), appOf('bound', …)], { target: 'erlang' })` loads both roots into the
host's one VM as the same module: an erlang module is named for the file's address in its app
(`erlangModule(addressOf(app, file))`, `opre/host.mjs`), and every app's root is `/`, `bv_2f`.
The second app's ops reach the first's module and fail `unhandled`. js and rust run each app's
build on its own. `main` has it; found writing `__tests__/opre/command`, which starts one host per
app instead.

## Work

- A module name unique across the apps of a host (the app's folder in it, or a per-app prefix),
  its build's record keyed to match.
- Test: two apps in one host, each answering its own ops, on every target.
