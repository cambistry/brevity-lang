---
created: 2026-11-26
---
# Reach a parent block's cell that the class's own block redeclares

From an actor of `T`, `class::base::count` (read or write) and `G::count` fail when `T`'s class
block redeclares `count`: "the class block of 'T' redeclares 'count', and reaching another
block's 'count' from an actor of 'T' isn't supported yet". That's the only case where
`class::base::count` differs from `class::count`. Without the redeclaration both name the one
inherited cell, which works, writes included (gaps-in-super-implementation).

Lower it as the block does for itself: `base::count` from `T`'s block is the parent block's.
An actor's `class::base::x` could go through its class block's `base::x`.

**Done (2026-11-27):** where the class's block sees another cell by the name, the actor's read or
write is a call to a protected accessor its class block gets (`__reachN`, `__reachN!`;
src/singleton_classes.js `reachThrough`), which reaches the cell as the block's own `base::x` does.
Also fixed: an actor's write to an inherited public block cell was dropped on js (untyped `$set`,
refused by the base's arm), and a write to a remote parent layer's cell was tagged `Anything` on
every target: writes now carry the cell's type. Tests in __tests__/classes/super.test.js.
