---
created: 2026-12-02
---
# Investigate: a line-continuation glyph outside strings

Today: a line continues when it ends in an operator, or inside brackets. In a double-quoted
string and an `=` fence, `\` before a line break joins the lines. No glyph continues a line of
code that ends in neither.

Expect: an answer to whether code needs one, and its spelling if so.

`notes/comments-and-fenced-text-2026-12-02.md` reserves every `\x` pair (a `\` followed by
anything but a space or the end of the line is a compile error), so a glyph can begin with `\`
without changing what any comment means.

Decide:
- Is there code the trailing-operator and bracket rules can't continue?
- The spelling: `\>` and `\>>` have been floated. `>>` is a binary operator.
- Where it goes: the end of the line it continues, or the start of the continuing line.

`\` then a line break is not a candidate: it is the empty comment.
