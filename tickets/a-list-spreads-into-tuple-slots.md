---
created: 2026-12-07
blocked: design
---
# Fix: a non-collection value spreads into a tuple; a List should spread into its slots

From review of `spread-and-rest-build-a-changed-tuple` (the user, 2026-12-07;
`notes/tuple-is-a-form-2026-12-07.md`, "What spreads").

Problem: on `881fdccc` both compile. On js `BvObject.pack` takes an untagged array's elements as
positionals, so a List spreads as it should by accident, untested; a number becomes a named part, a
wrong value with no error. erlang and rust not checked.

Expect:

- A List's spread puts each element in a positional slot: `(...xs, z: 3)` with `xs = [1, 2]` is
  `(1, 2, z: 3)`. Its length is known only when it runs, so this stays a runtime merge.
- A value of a core type that isn't a collection (Integer, Boolean, …) doesn't spread: a compile
  error naming the value and its type. A type may later spread in a way of its own (Text into
  characters); none does yet.

Tests: a List's spread on js, erlang and rust (in `__tests__/core_types/tuple_spread.test.js`),
and one compile-error case per non-collection kind, asserting the rule.

## Blocked (2026-12-30)

**The question: does a List's spread reach a tuple at all, given what landed today?**

- `notes/list-spread-and-gather-2026-12-23.md` settles this ticket: a List's spread scatters its
  elements into a tuple as a run, typed by its element type (`['%many', T]`, src/type_enc.js), its
  count the value's: `...tuple = ...list, 4`, `a, b, c = ...list`, `first, ...rest List = ...list`;
  a receiver of fixed arity checks the count as it runs. `several-values-take-the-spread-2026-12-28.md`
  keeps `...tuple = ...list, 4` (item 3).
- `main` 45ea535e2 (today, "The compiler refuses what doesn't fit") decided the other way where a
  spread is placed: "A place for one value takes one: a lone spread of a List or a Map … refused
  there, saying their count". Its tests refuse `return ...xs`, `return 1, ...xs`, `...[1, 2]`,
  `...t.xs` (`front/core_types/one_value_places`) and `...b = (...xs, z: 3)`
  (`front/core_types/tuple_spread`), all with "'...xs' spreads a List, whose length is known only
  as it runs: a tuple spreads", the 12-07 rule's wording (`tuple-is-a-form-2026-12-07.md`, "a
  compile error, for now"), which the 12-23 note supersedes. src/as_check.js `checkSpreadable`.

The ticket's second Expect is superseded either way: a plain value's spread is the value (`...n` is
`n`, 12-28 note; src/as_check.js `plainSpread`), not a compile error.

**Options:**

- **A. The 12-23 note:** a List scatters wherever a spread places values: a tuple built, a
  destructure's source, a reply, a call's args; a fixed arity checked as it runs. Today's refusals
  and their tests go. Every target: a merge of a List's elements as positionals, each tagged by
  the element type, and a count check in a destructure and a call.
- **B. Only where a tuple is held or taken apart:** `...t = ...xs, 4`, `a, b = ...xs`,
  `first, ...rest List = ...xs` (the note's examples, every one a bind's source); a reply's and a
  call's spread of a List stay refused, as landed today. A held run-typed tuple replied
  (`return ...t`) is then a reply of a count known as it runs, as a rest param's forward is.
- **C. Today's refusals stand everywhere:** the 12-23 note's scattering is superseded, and the
  ticket closes as Won't Do but for a note saying so.

**Leaning: B**, if today's refusal was meant (it names "a place for one value": a reply's spread),
else A. B keeps today's tests and builds what the note's examples show.

**Done:** nothing on the branch for this child. **Next:** with the answer, `checkSpreadable`'s
reach (src/as_check.js), the merge's run type (`mergedShape`), and each target's `ObjectMerge` of a
List part (js `BvObject.merge`, erlang and rust), with a runtime test on every target.
