---
created: 2027-01-01
branch: t/fix-an-empty-text-pattern-fails-on-erlang
---
# Fix: an empty Text pattern fails on erlang

Problem: on erlang, a Text method given `""` as its pattern raises `badarg`, since `binary:match`, `binary:split` and `binary:replace` refuse an empty pattern. js and rust answer:

```brevity
@f = {
  Text.index_of("abc", "")
}
```

js and rust reply `0`; erlang faults (`brevity_text_index_of`, `src/codegen/erlang/preambles.js:2234`). The same holds for every method whose pattern the program gives: `index_of`, `contains`, `before`, `after`, `split`, `replace`, `replace_first` (Text, and the grapheme and Blob forms in `src/codegen/erlang/method_tables.js` and `preambles.js`).

The bv board meets it in `countStyled` (`kanban/bv/__main__.bv:349`): for every card that isn't a parent, `count` is `""`, so the erlang board dies drawing under keys. `kanban/profile-bv.mjs --target erlang` then waits for quiet forever.

Expect: each method answers an empty pattern on erlang as js and rust do (`index_of` 0, `contains` true, and so on), one test per method on every target, and `profile-bv.mjs --target erlang` runs to its end. The erlang step of `optimize-and-or-inline-local-self-call-messages` waits on this, for its A/B profile.
