---
created: 2026-12-04
---
# Fix: a grant doesn't reach a callee known by value or by its own document

Follow-up to `a-ref-param-holds-a-granted-address-across-functions` (`5679b469`), from review.
That ticket's "any function" holds only for a callee `src/entry_grants.js` can name statically.

## Problem

`callSites` resolves the callee as a local lambda or the actor's own function by name
(`scope.get(name) ?? own.get(name)`), or as a dependency's function through its inline
document (`use Svc = "./svc" as { … }`, `deps` built from `d.interfaceDoc` only). Any other
callee falls through to "an entry is granted to a function with a '*' param", which misreads
the case: the callee may well have one.

- **A callee held by value:** a function passed as a param, held in a local or a cell, or read
  from a List; `obj.m(*c[k])` on an actor that isn't a dependency.
- **A dependency documented in its own file** (`use Svc = "./svc"`, the document from
  `remotes`, as for a `.bv` actor a `.bv` uses). Confirmed by compiling: `Svc.put!(*c[k], "v")`
  against `put!`'s extracted document throws the error above; the same call with an inline `as`
  compiles.
- **The extracted document loses the ref type:** `@put! = (x *Text, v Text) -> { … }` extracts
  as `{ "args": ["Actor", "Text"] }`, where the decision on the parent ticket says a doc's
  signature should say `x *Text`. So the receiver of a document can't tell a ref param from an
  `Actor` one. How a document states a ref param in general is
  `design-ref-params-in-service-documents`; this is the default already decided.

## Expect

- A grant to a dependency whose document comes from its file is checked against that
  document as an inline one is, and goes as its address.
- Extraction writes a ref param as its ref type (`*Text` / `&Text`).
- A grant to a callee known only by value: not decided. Settle with the user whether it goes as
  an address on the param's declared type (a function type carrying `*T`), or is refused. If refused, the
  error says so ("'*c[…]': 'f' isn't a function known here, so its params aren't"), not that the
  callee lacks a `*` param.

Done when the external-document case runs on js, erlang and rust, and the by-value case is
decided and built or refused with its own error.
