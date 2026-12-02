# The board's view and its cursor — 2026-12-01

Builds on `board-model-places-cards-2026-12-01.md` and `board-parts-are-actors-2026-12-01.md`.
The reference is the running board (`kanban/board.mjs`): the view paints what that paints.

## The view is an actor

`kanban/bv/view.bv`, reached with `use View = "./view"`. It reads the model's columns
(`Board.columns()`) and the tickets' titles (`Tickets.all()`), holds what is the screen's alone,
and paints through the terminal actor. The board's root starts it after the model has loaded.

## What it holds

- The terminal's size, as last told.
- The cursor's column, and the first column shown.
- Per column, by its slug: the cursor's row there, and the first card shown. A column keeps its
  row and scroll while the cursor is elsewhere, and across a change of the columns.

The model holds no cursor: two views of one model could differ.

## The layout

As the running board: the fewest columns that keep each at 50 wide or under and never under 40,
two held down to a 45-wide screen, one below that; three spaces between columns. The window of
columns slides just enough to keep the cursor's column shown, `‹` and `›` on the header where
more lie that way. A header is the column's name and its count, the cursor's as `row / count`. A
card is its title on one line, or two with the rest cut to fit. A column scrolls to keep the
cursor's card whole, and fills from the bottom when the rest would fit. Below: the selected
ticket's title and slug, then the keys.

## The cursor

Up and down step and wrap at a column's ends; a page (the body's height less one), home and end
stop at them. Left and right go to the next column, wrapping, onto the card nearest the same
screen line.

## Painting

On the terminal's size (at once, and on a resize), on a key, and when the model arranges again
(`sub Board.changes`). Every paint is the whole screen.

## Open

- The keys line names only the keys this view answers; it grows with each slice.
- A paint computes every shown card's lines again. Each lambda and each function of the file is
  a message to itself, so a large board will show what that costs.
