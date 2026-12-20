---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-use-name-is-the-file-s-own-in-an-address
---
# A `use` name is the file's own in an address

`notes/addresses-are-rooted-at-the-file-2026-12-19.md`, "A `use` name is the file's own".

`use File` is `:File` in the file (`to: ":File:2:read"`), and its reply comes back
`fr: ":File:2:read"`. `use A = "./a"` likewise: `:A`. Today the file sends to the host's name
(`File:2:read`), the host sets a service reply's `fr` to the `to` it was sent (opre/host.mjs,
command.mjs, dir.mjs), and a sibling file's reply carries its path (`/model/a.bv`).

It matters for ports: a port's `use` is resolved from its home, and a bare name inside a port
means its adopter's.

## Order

2 of 5 (`an-in-file-request-s-fr-is-rooted-at-the-file` → `a-use-name-is-the-file-s-own-in-an-address` → `an-inner-actor-names-the-actor-around-it-by-its-root-path` → `a-port-constructor` → `a-port-actor`).

- **Depends on** `an-in-file-request-s-fr-is-rooted-at-the-file`: `:Name` is that rule's spelling
  of a name in the file.
- **Blocks** `a-port-constructor`: a ported instance's `use` must stay its own.

## Work

- The `use` binding translates both ways: `:Name…` to the parent's name going out, the parent's
  back to `:Name…` coming in. For a service (`use File`, `use Command`, `use Dir`) and a file
  (`use A = "./a"`).
- A request from a `use`d file that this file didn't make arrives by its path
  (`/model/a.bv:go`): two spellings of one actor, by design.

Test (opre, every target): a service's reply and a sibling file's reply each read as `:Name`
through `(:fr)`, and a call through a handle (`:File:2:read`) routed out and back.

## Decision

2026-12-19, with the user: the translation is tested through the Plover reply, not `(:fr)`. A
reply's `fr` is the `to` its request named, so a request to the file addressed by a `use` name
shows it: `{ op: "one", to: ":Svc", fr: "c" }` goes out to the parent's name (`to: "svc.bv"`),
and its reply comes back to the caller `{ re: 4, to: "c", fr: ":Svc" }`; a handle's likewise
(`to: ":File:2:read"` out as `File:2:read`). Today the file answers such a request
`ex: { one: "unhandled" }` (js, erlang).

## Done

A request to the file by a `use` name (`to: ":Svc"`, or a path under it, `":Svc:3"`,
`":File:1"`) goes out under its source (`./svc`, `'a:./b'` quoted, `File:1`), `fr: ":"`, and
its reply (`re` or `ex`) comes back to the caller under the caller's id, `fr` the `to` it
named. js (`classes.js`, beside the test forward), erlang (`bv_use_relay_`, ahead of
`bv_route_at_`), rust (`bv_use_relay`, first in `dispatch`). The names are
`dependencyAddressing(ast).useSources`: a class reached through a dependency, and a `use`
that only destructures (`use :inc = "./math"`), name none.

Tests: `__tests__/cam/use_names.test.js` (js, erlang, rust, browser) and
`__tests__/opre/use_names/` (opre, on js, erlang and rust: a sibling file `:M`, and a `File`
handle the file holds, `:File:1`).

### Probed

| Shape | main | branch |
|---|---|---|
| `op: "n", to: ":Svc"` | `ex: { n: "unhandled" }` (js, erlang; rust not probed) | out `to: "./svc"`, back `fr: ":Svc"` (js, erlang, rust, browser) |
| args, a path under the name (`op: { add: 2 }`, `to: ":Svc:3"`) | not probed | out `./svc:3` with its args and `ty`, back `fr: ":Svc:3"` (all four) |
| an `ex` reply, a source holding a colon (`:Odd`, `"a:./b"`) | not probed | out `'a:./b'`, the `ex` back `fr: ":Odd"` (all four) |
| the file's own `Svc.n()` | `to: "./svc", fr: ":own"` | unchanged (all four) |
| opre: a sibling file `:M`; a held `File` handle `:File:1` `read` | not probed | `fr: ":M"`; `re: [text, version], fr: ":File:1"` (js, erlang, rust) |
| a destructuring `use :inc = "./math"` | — | names nothing (`dependency_address` green on all four) |
| `$sub` to `:Svc:n` | not probed | first reply relayed, later ones dropped (js, erlang): filed `a-sub-to-a-use-name-relays-only-its-first-reply` |

Not probed: a request by a `use` name while the file waits on its own call (erlang blocks
in the relay as in any call), and `use Command` / `use Dir` beyond `File`.

## Note from review (2026-12-19, accepted)

A `use` name beside a public actor of the same name (`@Svc = actor { … }`) compiles, as on
`main`; a request to `:Svc` is then the inner actor's on js and relayed out on erlang. Its
refusal is noted on `a-header-param-typed-by-a-type-its-own-body-declares-compiles` (step 5).
