---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/commit/5849361684c8440a34705e77a83a388abf620758
---
# single expression if else style

Prefer JS-style to lazy-make-it-work style, i.e. parens around the condition

Prefer:

result = if (x > 0) "success" else "failure"

vs

result = if x > 0 { "success" } else { "failure" }

which is needlessly ugly. The first one compiles. But UGLY!!
