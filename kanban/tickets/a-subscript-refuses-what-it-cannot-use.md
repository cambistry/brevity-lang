---
created: 2026-11-29
---
# A subscript should refuse what it can't use

Found 2026-11-29 while reviewing the Dir tickets. `src/parser.js`, the subscript loop after a
call: `expr[0]` and `expr["key"]` become an `IndexExpr`, but any other token inside the brackets
is taken and dropped. `tickets[slug]` parses as `tickets`, silently (memory/compiler.md: no
silent acceptance).

Want: a subscript that isn't a form is a parse error where it's met. What a subscript may hold
(a name, any expression) waits on the bracket design for collections and Dirs
(`dir-of-c-is-a-keyed-collection-of-files`); until then, anything but a literal number or text
is an error.
