---
created: 2026-12-05
---
# GraphemeText should be a view type over Text

The user (2026-12-05): GraphemeText works the same way in principle as the view types over
other types, such as `TicketFile` (`notes/type-views-get-and-put-2026-11-28.md`,
`type-view-chains-2026-11-29.md`): each composes a new type on top of an old one.

Expect: the two approaches could be harmonized, and probably should be: one mechanism for a type
built over another, whether the language ships it (GraphemeText) or a program declares it
(TicketFile).

Today: GraphemeText is a built-in with its own method table (`GRAPHEME_TEXT_METHODS`,
src/text_methods.js; a `GraphemeTextMethodExpr` and a per-target table on js, erlang and rust),
mirroring Text's methods by grapheme. `__tests__/core_types/grapheme_text.test.js` also
describes it as an injected actor (`use GT = "GraphemeText"`), which isn't what the compiler has.

Expect, one way to do it: `type GraphemeText(Text) { … }`: the value is the Text, and each function
is a pure get over it (`size`, `first`, `slice`), with a `set` put where one makes sense (`set
first`), so a cell of one writes through the lens. `as Text` (or destructure) is the value itself.
The methods are written once, in Brevity, over a few per-target primitives (segmenting text into
graphemes), not as three method tables.

To settle: which primitives (a `Text.graphemes(t) -> List[Text]` and an index?), what
performance a per-call segmentation costs against today's tables, and whether a type's
functions can reach the method form `g.size()` that code uses today.
