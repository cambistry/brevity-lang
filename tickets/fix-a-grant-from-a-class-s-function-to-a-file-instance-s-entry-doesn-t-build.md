---
created: 2026-12-31
branch: t/fix-a-grant-from-a-class-s-function-to-a-file-instance-s-entry-doesn-t-build
---
# Fix: a grant from a class's function to a file instance's entry doesn't build

From the review of `a-grant-reaches-a-callee-known-by-value-or-by-its-document` (2026-12-31). With an
inline document on `main` (748ed2e87) and on `t/a-send-is-checked-against-its-shape`, and with the
file's own document on the branch. The same grant from a file's handler is right.

Problem:

```brevity
use Svc = "./svc" as { put! (*Text, Text) => () }
C = () -> *{
  @log *List[Text] = []
  @[key Text] = { return "#{key}!" }
  set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
}
c = C()
K = () -> *{
  @k! = (k Text) -> { Svc.put!(*c[k], "v") }
}
kk = K()
@inClass! = (k Text) -> { kk.k!(k) }
```

js: `SyntaxError: Private field '#_wireOwn' must be declared in an enclosing class`; erlang: `variable
'C' is unbound`; rust: `cannot find value 'c' in this scope`.

Expect: it builds on every target, and

```
→ { id: '1', op: { 'inClass!': 'g' }, ty: 'Text', fr: 'c' }
← { id: '1', op: { 'put!': ['#<:~C:1:[g]>', 'v'] }, ty: ['*Text', 'Text'], to: './svc', fr: ':~K:1:k!' }
```

the entry going as the file instance's address, as from a handler. Which actor holds the entry is the
front end's, by the name's binding.

Tests: a runtime test, every target, beside `operators/grant_to_a_documented_file`.

## Done

Commit 5a889c95a on `t/fix-a-grant-from-a-class-s-function-to-a-file-instance-s-entry-doesn-t-build`.

- **Cause:** each target decided in its codegen whether the granting actor holds the entry's object, from the name's type (js `ours`, rust `rustNameTy`), and read the name as a local. In a class, `c` is the file's: not the class's to name, and not a local.
- **Fix:** decided once, in the front end (src/entry_grants.js `settleEntryHolders`, after `markOuterReads`). An `EntryAddress` carries its object's read (`read`, an `Identifier`, an enclosing actor's by its `to`) and `held`: the read isn't outer and its type is one of the file's classes. Both are in the tree's contract (`__tests__/front/operators/entry_address.front.test.js`). A held object is named as the actor names it as it leaves (js `#_wireOwn`, erlang `bv_wire_own_`, rust `bv_wire_own`). One read from the file is named there too, the file publishing it as it leaves, so the other file's `$get` at `:~C:1:[g]` is answered: js `_bv_rooted` asks the root's `_wireName`; erlang `bv_rooted_` asks the file's process (`{bv_wire_name, …}`, served with the classes' outer reads); rust `bv_rooted` publishes the handle (`c/1`).
- **Test:** `__tests__/operators/actor_entries.test.js`, under "an actor's entry granted to another file": class `K`'s `@k!` grants `*c[k]` to `./svc`; the post is `{ id: '1', op: { 'put!': ['#<:~C:1:[g]>', 'v'] }, ty: ['*Text', 'Text'], to: './svc', fr: ':~K:1:k!' }` and `./svc`'s `$get` there replies `g!`. The ticket's "beside `operators/grant_to_a_documented_file`" names no file on `main`; the entry grants to another file are in `actor_entries`.
- **Not in the fix:** a class declared in an instance granting the file's entry, not probed.

### Probed

| Case | js | erlang | rust | browser |
|---|---|---|---|---|
| the class's grant: the post's address | `#<:~C:1:[g]>` | `#<:~C:1:[g]>` | `#<:~C:1:[g]>` | (test) `#<:~C:1:[g]>` |
| `./svc`'s `$get` at `:~C:1:[g]` | `g!` | `g!` | `g!` | (test) `g!` |
| the file handler's grant (`@inFile!`) | `#<:~C:1:[g]>`, `fr ':inFile!'` | the same | the same | not probed |
| `grant\|entry\|cell_address\|function_value\|actor_entries\|request_from`, 4 targets | 20498 passed, shuffled | | | |
| front, js in full, shuffled | 6052, 5137 passed | | | |
