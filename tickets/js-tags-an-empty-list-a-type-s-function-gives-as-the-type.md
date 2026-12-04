---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/474bb42fced36d5b2641d123177eb7fa6ae27fa7
---
# Fix: js tags an empty List a type's function gives as the type

`main`'s board suite is red since 15d85891 (`List.find over a List of a type replies its
element, typed`): `kanban/bv/__tests__/lists.test.js`, "reads a status's cards", fails
`as List[Text]: got :Lines`. The full suite doesn't run the board project, so it landed green.
Blocks `the-board-model-places-cards-in-columns`.

```brevity
type Lines(Text) {
  lines = (ls Lines) -> {
    t Text = ls
    List.filter(Text.lines(t)) (l) { l != "" }
  }
}
@cards = (s Text) {
  ls Lines = Lines(s)
  xs List[Text] = Lines.lines(ls)
  return xs
}
```

`@cards("")` should reply `re: [[]]`, `ty: ['List[Text]']`; on js it fails. erlang and rust reply
right. The function's arm tags its reply with `_bvTyOf(re[0], [[":Lines", ":Lines"]])`: the
file's types, to know a typed value by. 15d85891's rule ("a List value, when the union's one
member besides null is a type, is that type") takes that for a `T | null` slot, so the empty
List (an array on js) is tagged `:Lines` and read back as a `Lines`.

Want: the rule only where the slot is `T | null` (it has a `null` member); the case above in a
test on js, erlang and rust; `npm run test:board` green on `main`.
