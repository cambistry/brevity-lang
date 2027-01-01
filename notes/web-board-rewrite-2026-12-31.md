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

## The shape built

Three files, each a script of both pages, loaded in order, each later one `use`s the earlier by
its path (`use Copy = "./copy"`), its document inferred from its source (src/extract.js), no
interface written out:

- **copy.bv, the branch's copy.** Its cells and Storage, the minute gate, the readers. It offers
  `@version` (bumped when the copy changes: with the last list, the last of the nearest tickets,
  each 200 tickets and the last), and reading functions: `@files`, `@kept`, `@texts(paths)`,
  `@listed(s)`, `@short`, `@left`, `@notice`. `@everything!` asks for every ticket; until a page
  does, only the columns file, the lists and the claims are read.
- **tickets.bv, the tickets.** It follows `Copy.version` and re-reads only the tickets whose sha
  moved. It offers `@columns` (a published cell, written only when it differs), `@face(slug)`,
  what a card shows, `@faces(slugs)` in the board's order, `@ticket(slug)`, `@parsed(slug, text)`,
  the one reading of a ticket's file for both pages, and `@find!(q)`, the filter.
- **board.bv, the page.** A `Pane` actor per column and a `Card` actor per ticket, kept by slug
  across redraws. Each card subscribes to its `Tickets.face(slug)` and writes its own cells only
  where they differ, so a commit redraws the cards it changed and no others. The page is its three
  parts as values, top of the file, then the appends.
- **t.bv, a ticket's page.** Its ticket is its text, read whole, parsed by `Tickets.parsed`: the
  copy keeps an old ticket short, and the text is the freshest. Its place (column, station,
  parent) is its `Tickets.face`, followed. The tickets it names are a `Names` actor a list, each
  subscribed to `Tickets.faces(slugs)`. It asks for every ticket, since only a parent's file says
  whose parent it is. `places` is gone.

## What the checks found

- **Cost.** On a mirror of the branch (1,600 files), a return visit shows its cards in about 10 s,
  as the earlier board did (8 s). A profile: the largest part is a `*Map`'s `put!`, which copies
  the Map (`fix-a-map-s-put-copies-the-whole-map`); next, the messages of about 1,600 card
  subscriptions, each `face` reply tagged and dispatched. A lookup set built with `put!` costs
  more than the `List.contains` scans it saves until that's fixed, so the files keep the scans.
- **`$unsub` on removal.** Not sent (`fix-a-removed-element-s-holes-keep-their-subscriptions`).
  Subscribing only to the cards on screen waits on it: until then every card keeps its
  subscription, and a card, once made, is kept.
- **Element replies.** A card's view from another actor, in a pane's live slot, works.
- **Inferred interfaces.** Work across files, by a relative path, terms included
  (`Tickets::Face`; the bare `Face` is `fix-a-used-file-s-term-named-bare-passes-the-type-check-and-fails-untyped`).

## Open

- A live slot or hole in a function's template that reads both a cell and a param loses the
  param (`fix-a-hole-reading-a-param-says-the-param-is-not-defined`). The files pass such values
  in as params to a template whose slots read only params, or split a view in two.
- Visible-only subscriptions, once `$unsub` is sent: a pane's window, and placeholders.
