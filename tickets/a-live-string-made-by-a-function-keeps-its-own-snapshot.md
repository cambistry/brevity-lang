---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-live-string-made-by-a-function-keeps-its-own-snapshot
---
# A live string made by a function keeps its own snapshot

From review of `a-snapshot-of-a-changing-cell-in-a-live-string` (`2f4bb7d7`), accepted with this
fix.

## The rule

A live string has two kinds of part:

- `#{ expr }` is interpolated once, when the string is made: its text is fixed from then on.
- `{{ expr }}` is live: whoever holds the string hears each change of what it reads.

At the actor's level a string is made once, as the actor starts. In a function it is made at each
call, and each call's string is its own value, with its own fixed text.

## Examples

At the actor's level (works today; unchanged):

```brevity
count *Integer = 1
label = "#{ count } at start, now {{ count }}"
\ label is made here, once: "1 at start, now {{ count }}"

count <- 2
\ label reads "1 at start, now 2"
```

In a function (wanted):

```brevity
count *Integer = 1
greet = () -> "#{ count } then {{ count }}"

a = greet()
\ a is made now: "1 then {{ count }}". a reads "1 then 1"

count <- 2
\ a reads "1 then 2": its fixed part stays 1, its live part follows count

b = greet()
\ b is made now: "2 then {{ count }}". b reads "2 then 2"
\ a still reads "1 then 2": making b doesn't touch a
```

Today, after `b = greet()`, `a` reads "2 then 2": both share one hidden cell holding the fixed
text, and each call overwrites it.

## Fix

Interpolate the `#{ }` parts when the string is made, and keep the result with the string, as a
lambda keeps its captured values per call (`a-lambda-s-captures-are-shared-by-overlapping-calls`).
Only the `{{ }}` parts re-run on a change.

- The hidden `*Text` cells go: making a live string writes nothing, so a function that makes one
  is not a writer and needs no `!`.
- js, erlang and rust.

## Tests

- The function example above, step by step: subscribe to `a`, change `count`, make `b`, change
  `count` again; `a` hears its own fixed part throughout, `b` its own.
- The actor-level example stays as `__tests__/core_types/live_text_snapshots.test.js` has it.
- The current watcher test writes both subscribers' replies into one `seen`, so it can't tell
  `a` from `b`; replace it with one that can.

## Open

How long a made string's address lives once its holder and subscribers are gone, and what reaches
it after that: decide with the fix, in `notes/live-text-holes-2026-12-05.md`.

## Decision (2026-12-06, the user)

A made string is its interpolated text plus bare holes. `#{ }` is interpolated into the text as
the string is made, as in any string: it is no hole and keeps no cell. Only each `{{ }}` is a
hole, and its address is that of where it's written, the same for every making (it reads only
actor state). So `a = greet()` is the text `"1 then "` and the hole `{{ count }}`; `b` is `"2 then "`
and the same hole. The value is its parts, as an element's children are (`List of (Text |
&Text)`): the holder subscribes to the holes and joins the parts itself.

- No per-making address and nothing stored: the Open question (how long a made string lives)
  goes away. A hole lives as any hole does.
- The hidden `*Text` snapshot cells go; making a live string writes nothing (no `!`).
- Next: how the parts travel (a function's `&Text` reply, a `&Text` param, a class's `&Text`
  param, a published `@label`) on js, erlang and rust, the tests the ticket lists, and the
  decision into `notes/live-text-holes-2026-12-05.md`.

## Plan (2026-12-06, working notes)

Today a live string is lowered to ONE hole function `@N` whose value is the whole text
(src/extract_passes.js `hoist`, `liveReplies`, `captureLiveSnapshots`), and every consumer takes
that one address (`closure_ref` with `live`, `subscribed`, `replied`, `grantOf`). Per the
decision the value becomes its parts.

**Representation (default taken, as element children have it):** a made string is a List of
(Text | &Text). A Text part is the literal text with its `#{ }`s interpolated as it's made; a
hole part is the address of its `{{ }}`'s own hole function (`#<:@N>`), one per hole as an
element's content holes are. On the wire, the List's elements are each Text (escaped, so a
literal `#<` is `\#<`) or an address; tagged `['%t', 'List', [['%or', 'Text', '&Text']]]`.
In a program, a hole part is held as an element child's is.

**Stages** (each green on js, erlang, rust before the next; `WIP:` commits on the branch):
1. Lowering: a live string's `{{ }}`s each lift to a hole `@N` (reply: the expression as
   Text); the string itself becomes a parts expression (a list literal of Text pieces and
   `closure_ref`s). `captureLiveSnapshots` and the `snapN__` cells go; no `!` from making one.
   A function replying one may take params (its `#{ }`s may read them; its holes still may not).
2. Reading as Text (a `Text` bind, `#{ }` of it, a `&Text` function param's read): join the
   parts, each hole's value now (own hole: a call; another actor's: `$get`).
3. A class's `&Text` param (`sub t, …`): subscribe to each hole; on any change, join and
   deliver. Element content: the parts spliced into the children. Attribute values: the same
   join, kept live.
4. Joins (`label + "!"`, `"a {{ n }}" + b`): parts concatenated. Published `@label`: its value
   the join, replayed when a hole changes.
5. Tests the ticket lists (function example step by step, `a` and `b` told apart), the
   actor-level example unchanged, the watcher test that tells subscribers apart; the decision
   into `notes/live-text-holes-2026-12-05.md`.

### Map (file by file)

- **AST:** `LiveText { parts: [{text: InterpolatedString} | {hole: '@N'} | {spread: Expr}] }`
  (src/ast.js, src/parser_types.js:26). Type: List of (Text | &Text).
- **Parser:** `buildInterpolatedString` (~466) returns a `LiveText` (no `snapshot` flags);
  `parseAttrs` (398) the same for a live attribute. Actor-level `label = "…"` (6131) becomes a
  plain binding made at start; published `@label` (5005) a hidden binding `label__parts` plus a
  public `@label` reading the join.
- **live_text.js `liveJoin`:** concatenates parts; a named operand or a call is a `{spread}`.
- **extract_passes:** the hoist (326) lifts each `{{ }}` to `@N` (its value the expression as
  Text); `firstNameIn` only on holes. Delete `captureLiveSnapshots`, the `snapshotWrites` half of
  `liveReplies` and its param refusal, effects.js:199 `snapshotWrite`. A local bound to one is a
  plain List value.
- **Reading as Text:** static shape lowers to an `InterpolatedString` of text parts and own calls
  `@N()` (no codegen). Dynamic: a `LiveTextJoin` node with a runtime join per target (js
  `#_liveJoin`, `$get` per foreign hole; erlang `bv_live_join_`; rust `bv_live_join`).
- **Function `&Text` param:** entry_grants `viaAddress` reads a held list by the join;
  `grantedLiveArgs` (extract 234) passes the list, tagged `['%t','List',[['%or','Text','&Text']]]`.
- **Class `&Text` param:** `subscribedLiveArgs` (extract 201) makes the handle carry parts. js:
  statements.js:130 one `$sub` per hole, joined on each reply; erlang `erlHoleSubscribe`
  (statements 1685) a 5-tuple `{inproc,Pid,Cls,Cb,Parts}`, `pushFnReplay` joins; rust
  `inproc_live_subs` beside `inproc_cell_subs`, `rustHoleSubscribe` (statements 3517).
- **Elements:** a literal or own call in content spliced into children (text runs and hole
  refs); `{{ name }}` stays one hole reading it as Text. Attributes become per-position parts
  lists; browser runtime.js:1249 joins them.
- **Hole part in-process:** js `_BvHole`; erlang `{bv_hole, N}`; rust a marker of its own.

Stages: 1 representation + static reads + bindings; 2 replies, function `&Text` params,
runtime joins; 3 class subscriptions; 4 elements and attributes (incl. browser); 5 cleanup,
note, index.md. Tests that change: live_text.test.js (bound-name `$sub` replays the hole's
own value; element hole children; a replying function may take params), live_text_values
(reply becomes a list), xml/attribute_holes (parts lists); snapshots gains the `a`/`b` case.

### Progress

- js green (whole project) on the branch, `WIP:` commits. Done there: `LiveText` (src/extract_passes.js
  `liveText`, made in a function only; actor level keeps one hole per string, its `#{ }`s in
  plain `snapN__` bindings made at start); `liveReplies` marks `liveReply` and tags the reply by
  position (`wireTag`: `Text` / `&Text`); `liveReads` joins live values read as Text
  (`LiveTextJoin`), refuses one stray in place; `&Text` args pass the parts (`liveArg`);
  element content splices a made string's parts (in place, or a no-param function's call);
  a live attribute is its parts (`{type: 'parts'}`; one hole alone stays that hole).
  js runtime: a made string is an array of Text and `_BvHole`s; `#_liveJoin`, `#_holeRead`,
  `#_sendHeld`; `sub` on a parts handle subscribes each hole and joins.
- Next: dom/browser (attribute parts lists in src/codegen/browser/runtime.js), then erlang and
  rust (LiveText value, join, `&Text` param read, class subscription to parts, attribute parts,
  reply tags), then the note and index.md files.
