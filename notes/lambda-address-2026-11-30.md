# A lambda has one address — 2026-11-30

Settles what `functions-as-values-2026-11-27.md` left per target (a lambda as a value is `#<:@N>`,
`N` numbered by each target) and corrects the hole example in
`from-names-the-sending-scope-2026-11-29.md` (`:~Box:1:@0`). The address itself is the one that
note decides a lambda sends from (`a-function-s-calls-come-from-the-function`, "a lambda's address
is fully qualified").

## Decision

A lambda's value is its address, the scope its code sends from, relative to its actor:

| Lambda | Value |
|---|---|
| A local named function `h` in `g` | `#<:g:h>` |
| An anonymous lambda in `g`, a `{{ }}` hole or an `on…` handler included | `#<:g:@0>`, `#<:g:@1>`, in source order within `g` |
| A lambda written to a cell `c` in `g` | `#<:g:c>` |
| A lambda at the actor's level (a cell's initial value, a hole in an `as` clause) | `#<:@0>` |
| One in an instance's function `make` | `#<:make:@0>` from the instance; `#<:~Box:1:make:@0>` from the actor that published it |

- **It is called there.** A request to the address runs the lambda: `{ op: '@0', to:
  ':build.:@0' }`, `{ op: 'h', to: ':g:h' }`. The op is the address's last token, as for any
  address; the whole address names the lambda.
- **An intrinsic to it targets the lambda:** `{ op: '$sub', to: ':create:@0' }` subscribes to the
  hole. A host reading or subscribing to a `{{ }}` hole uses the address it was given.
- **A call through the value reaches it,** in process or across the wire.
- **The address is the same on every target.** How a target names the arm that answers it is its
  own.

## Why

- One address for what a lambda sends from and where it's called: a reply and a request reach the
  same place.
- Numbering within a scope keeps an address stable when code elsewhere in the actor changes.
