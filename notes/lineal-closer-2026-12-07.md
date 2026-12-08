# A lineal closer names its binding after a space — 2026-12-07

Supersedes the closer of `lineal-bodies-2026-12-02.md` ("The closer" and "A labelled construct's
own `end#label`"); the rest of that note stands. From `lineal-closer-with-a-space` (the user).

## Decision

A `-->` body closes with `end` and the binding's name as it's bound, after a space, or in parens:

```brevity
end get       \ protected: get
end @get      \ public: @get
end #get      \ private: #get
end(get)      \ the same, in parens: end(@get), end(#get)
```

- The closer starts its line, and names exactly the binding it closes; a silent name's dot is left
  off (`end log` for `log.`). Any other name is an error that says which to write.
- Written against `end` (`end#get`, `end@get`), it is no closer: an ordinary parse error.
- A labelled construct's closer is the label the same way: `#loop repeat …` then `end #loop`,
  taken by the construct before the body looks for its closer.
- There is no bare `end`.

## Reasons

- The closer reads as the binding does, sigil and all, so a protected `get` and a private `#get`
  close differently, as they're bound differently.
- `end` is a keyword only as a closer, at the start of a line, so a name after it is unambiguous.
