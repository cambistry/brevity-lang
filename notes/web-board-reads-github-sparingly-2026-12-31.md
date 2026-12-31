# The web board reads GitHub sparingly — 2026-12-31

The Brevity board (site/board/board.bv) and its ticket page (t.bv) read the `kanban` branch from
GitHub, with no sign-in. GitHub's API answers 60 reads an hour from a network; raw files
(raw.githubusercontent.com) aren't counted against it.

## Decision

- **The copy is the page's.** Each file is kept in Storage by its blob sha, with the head and its
  file list. A visit shows the copy at once and reads only the files whose sha it hasn't got, raw.
- **The head is read once a minute at most, by one page.** A tick every 5 seconds reads it only
  when the minute kept in Storage (`polled`, the time's first 16 characters) isn't this one, then
  keeps this one. A page loaded again, or opened beside another, shows the copy and reads nothing
  until the minute is out. No date arithmetic: the minute is text.
- **A page that finds the minute taken** takes the head another page kept, from Storage, if it
  differs from its own, and reads only the files that aren't in Storage.
- **A moved head costs a tree read** (one more API read); its files come raw.
- The browser asks for the head again by its ETag, and GitHub doesn't count an answer that it
  hasn't changed (304), so a quiet minute costs nothing against the 60.
- The ticket page reads its one file raw, and nothing from the API.
- The waiting notice counts its own 5-second ticks, so a read that fails doesn't stop the count.

## Open

- Several browsers on one network still share the 60: at one tab each, each moved head costs two
  reads (the head and the tree).
