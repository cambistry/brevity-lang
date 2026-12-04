---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/b06933b36d225abb34b9d5f70b4a0e2b2d9434ca
---
# Fix: a statement `if`'s branch values aren't warned as doing nothing

Follows `fix-the-last-value-of-an-arrow-block-is-warned-as-unused`.

Problem: `src/unused_values.js` checks an `if`'s `then`/`else` as bodies whose last line is
their value. That holds when the `if` is used: a body's last line, bound, or returned. When
the `if` stands as a statement, its branches' last values do nothing, and none warns:

    @g = {
      if k == 1 { 5 } else { T(a: 2) }
      return 2
    }

Neither `5` nor `T(a: 2)` warns. (Before the fix above, `T(a: 2)` warned only because every
`ExprStatement` did.)

Want: a branch's last line counts as used only when its `if` is. A statement `if`'s branch
values warn as any value nothing takes does, nested `if`s included.

Done when: tests cover a statement `if`'s branch tail warning and a used `if`'s not warning;
the full suite is green.
