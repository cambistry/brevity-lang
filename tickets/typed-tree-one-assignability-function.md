---
created: 2026-12-09
---
# Typed tree: one assignability function

Phase 1 of `notes/typed-tree-2026-12-09.md` (decision 5, and the literal rule under "Rules
settled").

Today a rule is implemented more than once: a Decimal literal into a `Float` is accepted by a bind
(`x Float = 1.5`) and a param default, refused by a return ("a path returns Decimal") and a term's
field ("'Decimal' is not assignable to 'Float'").

Want: one function, `assignable(from, to)` over encoded types, that every check, overload choice and
literal uses; the checks' own comparisons go. The literal rule in it: a literal takes the numeric
type declared where it's written, when it's exact in it (an Integer literal into a Decimal or a
Float, a Decimal literal into a Float; a Float literal into a Decimal refused).

Tests: the literal rule in each place (a bind, a default, a return, an arg, a term's field), on
every target, compiled and run.

The reply-shape matrix's report (`the-reply-shape-matrix-builds-through-each-target-s-compiler`)
is read before and after: no row worse, the rows turned green named in the Done section.

## Decision (2026-12-09, the user's): exact and at least as wide

A literal goes only into a numeric type at least as wide as its own that holds it exactly: an
Integer literal into a Decimal or a Float, a Decimal literal into a Float. A Decimal literal into an
Integer (`x Integer = 1.0`) is a compile error, whatever its value.
