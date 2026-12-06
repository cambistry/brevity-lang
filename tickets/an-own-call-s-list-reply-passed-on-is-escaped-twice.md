---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-own-call-s-list-reply-passed-on-is-escaped-twice
---
# Fix: an own call's List[Text] reply, passed straight into another, is escaped twice (js)

Found landing `top-ticket-line-of-the-last-three-board-columns-is-offset`. An own call is a
message: its Text args go escaped and come back plain. A `List[Text]` one own call replies,
passed straight as an arg to another, comes out with each `\` doubled once more:

```brevity
wrap = (ls List[Text]) -> List.map(ls) (l Text) -> { "<#{l}>" }
pass = (ls List[Text]) -> ls
@two = (t Text) -> {
  ls List[Text] = pass(wrap([t]))
  return Text.size(List.first(ls) as Text)
}
@three = (t Text) -> {
  ls List[Text] = pass(pass([t]))
  return Text.size(List.first(ls) as Text)
}
```

With `t` holding two backslashes (`a\\\\b` on the wire), `two` replies 8 and `three` 6, not 6
and 4. Bound to a typed local first (`a List[Text] = pass([t])`, then `pass(a)`), it's right. Seen
on js (main at 2685ab24, before and after the List-cells fix); erlang and rust untried.

The board works around it in `bodyOf` (`kanban/bv/__main__.bv`): `claimed` is bound before
`checkStyled` takes it. Drop that binding with the fix. Tests: the three functions above, on js,
erlang and rust, in `__tests__/types/type_wire_text.test.js`.
