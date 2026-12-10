---
created: 2026-12-02
---
# Fix: kanban/bv lists' cards of a status with no list fails its `as List[Text]`

`kanban/bv/__tests__/lists.test.js` ("reads a status's cards in order, its blank lines
dropped; none for a status with no list") is red on `main`: `@cards('todo')` with no
`todo` list replies `ex: { cards: 'as List[Text]: got :Lines' }` in place of `re: [[]]`.

`kanban/bv/lists.bv`'s `@cards` reads `l Lines | null = lists[status]`, then
`ls Lines = l ?? Lines("")`, then `xs List[Text] = Lines.lines(ls)`. Likely from the
2026-12-01 landings on value tagging and `as`/`??` (`4041a10e`, `df5858d1` and later),
which `npm run test` doesn't cover: the board project runs it. Bisect from `44d18dcf`.

## Fixed by 474bb42f

`474bb42f` (Fix: js doesn't tag an empty List a type's function gives as the type) fixed this,
landed without this slug: an empty List a type's function replied was tagged `:Lines`. The lists
test is green on main (2026-12-02), with `@cards` unchanged; nothing left to do here.

testing edit
