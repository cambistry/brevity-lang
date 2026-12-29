---
created: 2026-12-15
---
# Boolean conditions should cover list predicates, `Anything`, untyped nodes and `repeat until`

Follow-up of `a-condition-refuses-a-nullable-boolean`, from its review (the user's decisions,
2026-12-15). Design: `notes/boolean-conditions-2026-12-15.md`.

Expect: each item below (today's behaviour is marked where it differs).

- **A list predicate is a condition.** A lambda's reply to `List.filter`, `List.find` (and any other
  predicate) is judged as a condition: a `Boolean?` refused, a `T?` a presence test. Today: the
  branch already does this. Expect: document it in the note and `LANGUAGE_OVERVIEW.md` "Conditions",
  and test it (refused, and a `Text?` predicate's presence running).
  ```brevity
  List.filter([0, 1], (i Integer) -> List.at(flags, i))   \ expect: refused, a Boolean?
  ```
- **A union holding Boolean names what to say.** Today: `if (x)` with `x Boolean | Text | null` is
  refused (right), but the message reads "takes a Boolean, or a value that may be null: 'x' is
  'Boolean | Text | null'", which the value seems to meet. Expect: say it must be narrowed: e.g.
  "'x' is 'Boolean | Text | null': say which is meant: 'x == true', 'x != null' or 'x as Text'".
- **An untyped node is a compiler bug.** Today: `checkConditions`' `judge` reads a node with no `ty`
  as a truth test. Expect: every node is typed (notes/every-name-is-typed-2026-12-08.md), so throw
  instead.
- **`Anything` in a condition is refused until narrowed** (the user, 2026-12-15; settles the note's
  Open item). Today: a miss on a `List[Anything]` reads like a stored `false`, and an `Integer` held
  as `Anything` would pass where a declared one is refused. Expect: refused, the ways out being
  `a == true`, `a != null`, `a as Boolean`. Update the note's Open section; resolve every such
  condition in the suite's sources, fixtures and the bv board (built and `--print`ed on js, erlang
  and rust, the same).
- **`not f` of a `Boolean?` refused** (the default taken) is confirmed: record it as decided.
- **A `repeat until` test:** a `Boolean?` refused, a resolved one running, on every target.
