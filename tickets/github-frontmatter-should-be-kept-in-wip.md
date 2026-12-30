---
created: 2026-12-30
---
# github frontmatter should appear whenever there is an origin branch

Noting that the commit link isn't always appearing even when a ticket has the branch icon and is in WIP.

More basically, let's simplify the scheme. Currently:

commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-function-value-reaches-the-function-it-names

But that is a lot of redundant info. Instead I suggest:

branch: t/a-function-value-reaches-the-function-it-names

A branch should be created immediately on origin when work begins, so the presence of the `branch` key immediately tells you whether or not to enable the `g` keystroke.

The second key give a simple way to know whether to enable the `g` key functionality, which only goes away when the branch is removed from origin when landing. The `g` keystroke expands the branch to the full link `https://github.com/cambistry/brevity-lang/compare/main...t/a-function-value-reaches-the-function-it-names`

