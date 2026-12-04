---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/348196928598423614c972b2bc133ffb53f43c33
---
# Fix: js binds a typed local from an `if` without its type's conversion

Found in `the-board-peeks-at-a-ticket`, in `kanban/bv/__main__.bv`:

    pane List[Text] = if split { splitPane(chosen, below, room) } else { [...] }

compiles to `_if3 = BvObject.one(…selfSend(… "~splitPane"))`, then `const pane__1 = _if3`: the
`_bvAs` a typed binding of a call gets (`x List[Text] = splitPane(…)`) is skipped. The branch's
list stays a raw JS array, and the screen read it as one `undefined` line. Binding each branch's
value to a typed local first, then choosing between the locals, is right.

Same family as `fix-js-a-private-call-as-list-at-s-index-is-not-unwrapped` and
`fix-js-a-cell-set-from-a-remote-call-holds-its-promise`: a reply used anywhere but the right
side of its own typed binding. (`Math.max(1, boardHeight() - 2)` failed the same way, a BigInt
from an unconverted reply.) Worth fixing together.

Done when: a typed binding from an `if` whose branch is a call gets the type's conversion, on
every target (a test), and the full suite is green.
