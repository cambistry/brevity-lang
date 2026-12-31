# The web board's next shape — 2026-12-31

Direction for the next rewrite of site/board/ (board.bv, t.bv), from the user. Builds on
`board-parts-are-actors-2026-12-01.md` and `board-columns-watch-what-they-show-2026-12-04.md`,
the console board's model, and `web-board-reads-github-sparingly-2026-12-31.md`, which stands.
The board is for public eyes: it shows the language off.

## Direction

- **Actors and subscriptions carry the data flow.** Today both pages are scripts that recompute
  and redraw whole columns, with almost no published cells, and `sub` only to the Clock. The
  parts should be actors whose published cells and reading functions the view subscribes to:
  - the branch's copy (`@head`, `@text(path)`, the minute gate, Storage and HTTP);
  - what a ticket is, used by both pages (its front matter, fields, title, slugs), in place of
    the copies the two files now each hold, some already drifted (`titleOf`, `jsText`, `rawUrl`);
  - a `Column` per status, its cards from its list file.
  A changed ticket redraws its card; a changed list, its column. The filter is a cell the cards
  read. The ticket page shows its ticket live from the same model, and reads its column and
  parent from the lists, not from a `places` blob the board writes to Storage.
- **Only what's visible keeps a subscription up.** As the console board's `Column` holds a window
  (`top`, `height`) and reads only the tickets in it, a web column subscribes only to the cards
  on screen, a little past each edge; the rest stand as placeholders of a known height. While a
  filter is set, every title is read.
- **The templates are featured.** The markup is the page's clearest part, written as markup:
  laid out on lines of its own, a part per element worth naming, slots (`{ }`, `{{ }}`) where the
  data flows in, so a reader sees the reactivity in the template. No long one-line strings of
  markup, and no JS `eval` where a template or a service can do it.

- **The highest level comes first.** A file calls forward, so it opens with its top-level logic
  (the page, what it shows and how it's kept current) and calls down the file, or out to the
  files it uses, for what supports it. A reader meets the whole before the parts. Today's files
  run the other way: helpers first, the page last.

## To check first

- The cost: about 1,500 tickets, Done alone 1,064. Measure a column of `{{ }}` cards on a local
  mirror before building on it.
- Whether removing an element a template made sends `$unsub` for its `{{ }}` subscriptions.
- Element replies in a child slot: an element-typed reply and a `Text | Element` one are broken
  (Exterminate), and a card made by another actor meets exactly that.
- A page's `use` of another script it loads works (`__tests__/browser/script_file.dom.test.js`)
  with its interface written out (`as { … }`); whether it can be inferred decides how much the
  shared ticket file repeats.
