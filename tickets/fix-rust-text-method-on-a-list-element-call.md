---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/2a8e0347f696c8647efd53d4d7b83865ce897aa6
---
# Fix: rust calls a Text method on a list element as if it were a string

Found in `text-is-nfc-where-it-enters-a-program`. On rust, a Text method applied directly to a
List call's result doesn't compile; js and erlang run it:

```
@listed = (ts List[Text]) -> Text.size(List.first(ts))
```

```
error[E0599]: no method named `chars` found for enum `Value`
  bv_list_first(&ts__1).chars().count()
```

`bv_list_first` returns a `Value`; the Text method's codegen expects a Rust string. Bound first
(`t Text = List.first(ts)`), it compiles.

Fix the general path: a Text (or other typed) method's argument that is a call returning a
`Value` is converted to the type the method takes, whatever the call. Check the other
collection calls (`List.last`, `List.at`, `Map.get`) and the other types' methods.

Done when: the form above runs on rust, with a test, and the same for a `List.last` and a
`Map.get` argument.
