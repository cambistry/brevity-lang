---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-two-apps-in-one-host-share-a-root-module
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

## Done

Each app runs its erlang actors in a VM of its own (`vmOf(app)`, `opre/host.mjs`), as js and rust
run each app on its own; modules keep their names (the file's address in its app). A module named
for its app too (a hash of its folder) was tried first. The suite refused it: two copies of one
app (another root, a worktree) no longer share kept builds (`opre/build` "another root with the
same code builds no binary"). Cross-app messages go through the host as before.

Test: `__tests__/opre/apps`, two apps in one host, both with a root at `/` and a file at `/model/m`:
an op both roots have, an op only one has, and each `/model/m` read through its root, on js, erlang
and rust.

### Probed

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| op both roots have | right | ✕ (the first app's) | right | right | right | right |
| op only the second root has | right | ✕ `unhandled` | right | right | right | right |
| `/model/m` in each app | right | ✕ | right | right | right | right |

Not probed: a `.bv` file shared by two apps through a path outside both (none in the tests; the host
loads it once, in the first app's VM).
