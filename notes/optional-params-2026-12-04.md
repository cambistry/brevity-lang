# Optional fields and params are those with defaults — 2026-12-04

Decided with the user (ticket `redesign-optional-params`). Supersedes the `?` field marker of
`types-implementation-plan-2026-04-27.md` (slice 11) and the `? ` slot prefix of the interface
notation. Builds on `param-default-expressions-2026-11-10.md`.

## Decision

- **No optional marker in declarations or param lists, only defaults.** A field or param with
  a default may be omitted; nothing else may.

  ```brevity
  type User(id: Text, nickname: Text = "")
  type Seen(at: Text?)                     \ a nullable one defaults to null unwritten
  greet = (name Text, title Text?) -> …    \ and so does a nullable param
  ```

- **A nullable type defaults to null unwritten,** in a field or a param. A nullable positional
  that a required positional follows stays required: its default couldn't be used.
- **Types show optional fields and params bracketed,** in function types, interface text,
  shown types and messages; never in declarations:

  ```
  (Integer, [Integer, Integer]) -> ()
  (req: Boolean, [opt: Text]) -> ()
  (Text, [Text], x: Integer, [y: Boolean]) -> ()
  ```

  - A positional group is filled from the left: its first without its second, never the
    second alone. A named group's fields are each optional on their own. No nesting.
  - **One shape:** required positionals, one optional positional group, required named, one
    optional named group. A group mixing positional and named, or a second of one kind, is an
    error.
- **The prefix `?` is gone** from field and param positions. `T?` (nullable) and the `(expr)?`
  presence test are other forms.

## Defaults taken

- **A type field's default is a literal** (`""`, `0`, `-1`, `1.5`, `true`, `null`) of its type.
  A type has no body to run an expression in, and a constant is one every target can apply.
  A param's default stays any expression, run in the callee.
- **A value is whole.** An omitted field takes its default where the value is built and where
  it is decoded, so a sender that omits a field is read with the receiver's default, and a field
  read is always of its type.
- **A null field is sent as null** (2026-12-06, the user): absent is not null
  (`object-model-2026-12-02.md`), and dropping a null would erase that for the receiver (`? key`,
  `Object.has`, one without the type's defaults, a service in another language). Only an absent
  field is left out: a named one dropped, the positional values ending at the last present.
- **The wire is otherwise unchanged:** a document marks a field or param with a default
  `optional` (`%opt`); the default itself is the callee's, not part of the contract.

## Open

- A Decimal default isn't filled in on decoding (each target holds Decimals differently).
- Type inference from defaults (`(x = 1, state: = "complete")`) is
  `type-inference-from-defaults`.
