---
created: 2026-12-05
---
# Fix: the bv board's view test loses the cursor under load

In `npm run test:board`, about one run in four (on `main` too), two tests in
`kanban/bv/__tests__/view.test.js` fail together; run alone, the file passes every time.

- "a change on disk keeps the cursor on its ticket, and a carried card where it is carried; a
  drop goes by its neighbours": the cursor is on Iota (`reJected 1 / 2`) where Eta
  (`2 / 2`) is expected, and the list's order is Iota, Eta.
- "a claimed card under the cursor keeps its handle in its station's colour": the line under the
  cursor isn't reversed, so it follows from the first.

Find whether the test reads a screen before the board has come to the change on disk (a test
race), or the view places the cursor from a stale arrangement (a board bug).
