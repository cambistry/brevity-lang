---
created: 2026-11-26
---
# Design: always require the lambda arrow; `List.map(xs) (x) { x * 10 }` is not super pretty

Today, when filed (2026-11-26): the arrow may be left out, as in the title. Since then,
`notes/lineal-bodies-2026-12-02.md` makes `(params) { … }` no form.

Expect: a possible solution. Always require the lambda arrow. This connects the args to the function
body.

(args) { body } // today; out
(args) -> { body } // expect

So the title case becomes: List.map(xs) (x) -> x * 10 // or { x * 10 }

Does that read better? I think so. I'd switch over to vbars if they weren't needed for type union.

Discuss.
