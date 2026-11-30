# A handler reads its request's fields in a second param group — 2026-11-30

Decided (the user). Answers the open "how a receiver reads its request's `from`" in
`creator-from-calling-scope-2026-11-26.md` and `from-names-the-sending-scope-2026-11-29.md`, and
supersedes 11-29's rule that a receiver never sends a request to `from`.
Ticket: `a-mechanism-for-getting-the-from-key-of-an-incoming-message`.

## The form

A second paren group after the params binds fields of the incoming message:

```brevity
@make = (kind Text)(:from) { … }          // binds from
@make = (kind Text)(from: f) { … }        // binds it as f
@make = ()(:from) { … }                   // zero params still write ()
Box = *(value Integer)(:from) { … }       // a constructor reads its $new's from
@log = (line Text)(msg) { … }             // the whole message (not yet: see Later)
```

- **Only `from` at first.** Any other key in the group is a compile error.
- **It's not part of the signature.** The caller never passes it. Service docs, arity and
  overload dispatch see only the first group.
- **It's declared.** The header shows that the function depends on its caller.
- **`from` is Text,** the address as it arrived. Making an address of it is explicit: by
  interpolation once backticks land (`` `#{from}` ``, `backticks-as-dynamic-names-2026-04-16.md`).
- **It's advisory.** `from` is unsigned and any hop can rewrite it, so it is not used for
  authorization.
- **The caller is addressable, and a callee may send to it.** A request to the address made from
  `from` calls the sending scope: a callee can call back for more information or to manage a
  process. Nothing in the language stops it. Supersedes the "a receiver never sends a request to
  it" half of `from-names-the-sending-scope-2026-11-29.md`'s "`from` is a reply address only";
  the runtime still sends nothing to `from` but replies.
- **Passing an address is the proper form.** A caller that expects to be called back passes
  `self` or a function (`&f`) as an arg, which states the contract in the signature and is
  typed. Calling `from` is allowed without one, at the callee's risk.

## Why this form

- **Brevity is bound to Opre on purpose.** A change to the envelope is a language change, and
  that's intended. The group can open further fields, up to the whole message, without a new form.
- **Rejected: a reserved `%m` param.** `%` is modulo and the prefix of wire wrapper keys (`%t`).
  A param the caller never passes would also leak into the published signature.
- **Rejected: a trailing destructure, `(x, y, (:from))`.** A parenthesised slot is a positional
  arg destructured (`nested-destructuring-in-params`).
- **Rejected: a reserved name `from`, like `self`.** It's light, but it takes a common param
  name (`range(from, to)`) and hides the dependency on the caller.

## Open

- **The call without a message.** In a direct local call, `from` is presumably the calling
  scope, known statically (the 11-29 table).
- **Lambdas.** A lambda has its own address (11-29), so a `{{ }}` hole read by a host gets that
  request's `from`, not its enclosing function's. That's unlike `super`, which in a lambda is the
  enclosing function's.
- **Ordering with a return type** (`return-types-in-the-header-2026-11-25.md`):
  `(x)(:from) : T { … }` seems natural.
- **Address values.** Comparison (equality and maybe prefix, as in "inside this scope"), and
  possibly an `Address` singleton for building and taking apart addresses.

## Later: more fields, and the whole message

- **JSON maps to Brevity structures:** objects to Objects (which are also lists), arrays to
  Lists.
- **The runtimes already carry each message as an object** (a JS object, an Erlang map, Rust
  JSON) with fields of their own (e.g. js `_replyTo`, `_route`). Exposing it means deciding which
  of those fields are part of the message and which stay runtime plumbing.
