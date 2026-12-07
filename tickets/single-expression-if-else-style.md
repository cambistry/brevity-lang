---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/single-expression-if-else-style
---
# single expression if else style

Prefer JS-style to lazy-make-it-work style, i.e. parens around the condition

Prefer:

result = if (x > 0) "success" else "failure"

vs

result = if x > 0 { "success" } else { "failure" }

which is needlessly ugly. The first one compiles. But UGLY!!
