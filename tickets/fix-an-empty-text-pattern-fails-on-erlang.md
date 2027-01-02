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

## Done

The rule: an empty pattern is found at the start of any value, the empty one too. Split on, it gives the value's units: a Text's scalars, a grapheme Text's graphemes, a Blob's bytes, and none for an empty value. Replaced, it goes before each unit and at the end; replaced first, at the start. This is what js gave for an ASCII Text, and what each type's `size` counts.

The targets disagreed beyond erlang's fault, so each changed:
- erlang: `bv_match_`, `bv_split_`, `bv_replace_all_`, `bv_replace_first_` (`preambles.js`) take `""` before `binary:*` refuses it. `index_of`, `contains`, `before` and `after` go through `bv_match_`. `split` and `replace` are told their unit by their table. `replace_first` has no unit.
- js: `split("")` and `replaceAll("")` worked in UTF-16 units, halving an astral character (`"a😀"` split into `a`, `\ud83d`, `\ude00`), and a Blob went by its text, not its bytes. `_bv_split`, `_bv_replace_all`, `_bv_blob_split` and `_bv_blob_replace_all` follow the rule.
- rust: a split on `""` added an empty first and last part (`["","a","b","c",""]`), and a Blob went by its text. `bv_split_in`, `bv_replace_in`, `bv_blob_split` and `bv_blob_replace` follow the rule.

Each target's helpers are its runtime's methods, as every other method in these tables is. No shared rule is decided in a codegen.

The test, `__tests__/core_types/empty_pattern.test.js`: one case per method, each on a Text, a grapheme Text and a Blob (`"é"`, two bytes), with an empty value for `index_of`, `contains`, `split` and `replace`. It passes on js, erlang, rust and browser.

Found, filed: `fix-rust-grapheme-text-splits-graphemes-into-scalars`. rust's `bv_graphemes` cuts at each scalar, so a combining mark is a grapheme of its own there. This test's grapheme values keep to graphemes of one scalar; that ticket tests the rest.

### Probed

| Probe | Before | After |
|---|---|---|
| `Text.index_of("abc", "")`, and `contains`, `before`, `after`, `split`, `replace`, `replace_first` on Text and Blob, erlang | every one `error` (badarg) | as js: `0`, `true`, `""`, `"abc"`, `["a","b","c"]`, `"-a-b-c-"`, `"-abc"` |
| `Text.split("a😀x\u{301}", "")` | js `a`, `\ud83d`, `\ude00`, `x`, `\u{301}`; rust `""`, `a`, `😀`, `x`, `\u{301}`, `""` | all three: `a`, `😀`, `x`, `\u{301}` |
| `Text.split("", "")` | js `[]`, rust `["",""]`, erlang error | all three `[]` |
| a grapheme Text `"a😀x\u{301}"`, `split("")` | js `a`, `\ud83d`, `\ude00`, `x`, `\u{301}`; erlang error | js and erlang `a`, `😀`, `x\u{301}`; rust `a`, `😀`, `x`, `\u{301}` (the filed ticket) |
| the board on erlang, the live `.kanban` (`profile-bv.mjs --target erlang --keys 40`) | dies drawing under keys; the profiler waits for quiet forever | runs to its end: start 3109 ms / 4352 messages; a cursor key 11 ms, 11048 bytes (js: 11048) |
