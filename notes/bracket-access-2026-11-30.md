# Bracket access: `[key]` on types and actors — 2026-11-30

Decided in discussion. Settles `design-bracket-access`. Builds on
`type-views-get-and-put-2026-11-28.md` (a view's get and `set` put), `type-view-chains-2026-11-29.md`
(writes through a chain) and `file-and-dir-are-host-services-2026-11-29.md` (a Dir's entries).

## A subscript holds any expression

`tickets[slug]`, `xs[i + 1]`, `tickets[t.slug]`. A capitalized name right after a type is still
a type argument (`File[C](…)`, `Dir[TicketFile]`). One key per subscript for now; `m[r, c]` is
later.

## On a type: a view named by its key

A type declares `[key]` as it declares a named view, with the key in the brackets and the value
(and, for `set`, the new element) in the parens:

```brevity
type Collection(List[Text]) {
  [i Integer] = (c) -> Text? { … }
  set [i Integer] = (c, v Text) -> Collection { … }
}

x = c[2]            // [i] with i = 2
c[2] <- "x"         // on a cell: get, set [i], write the cell
c[t.n].size         // a chain through the entry, by the view-chain rules
```

- The brackets hold what the caller writes in them; the parens hold the value, as every entry of
  a type's block takes it (`front_matter = (doc) -> …`, `set front_matter = (doc, fm) -> …`).
- **A missing key reads `null`:** `[]`'s return type is nullable (`T?`), so `c[k] ?? d` works.
- **Several key types** are a clause list: `[i Integer] = …` then `[name Text] << …`.
- **No `[]`, no subscript:** `c[k]` on a type that declares none is a compile error. A type's
  `as List[…]` is not read through by `[]` (`no [] through a view`, 2026-11-28).
- **No `set [k]`, read-only:** `c[k] <- v` is a compile error, as for a view with no `set`.

## On an actor: an entry is an address

`c[k]` on an actor builds the entry's address and sends nothing, as a field of a value is a part
(`type-view-chains`). Using it sends to that address what a cell gets: a read `$get`,
`c[k] <- v` `$set`, `sub c[k]` `$sub`.

```brevity
C = () -> *{
  @[key Text] = { … }                 // answers $get at c:[key]: public
  set @[key Text] = (v Text) { … }    // answers $set
  [key Text] = { … }                  // protected, as a bare name is
  #[key Text] = { … }                 // private
}
```

- It is a handler, so it takes the actor's sigils and no receiver param. `set @[key]` takes the
  new value as its param, as the write-only cell's `set label (Text)` does.
- **The entry's token is the key in brackets:** `c:[keys]`, `Dir:1:[a/b/slug]`. Bracketed, a key
  can never be a member name (`Dir:1:keys` is the member, `Dir:1:[keys]` the entry) or an
  instance ID (`C:3` against `C:[3]`). A key holding a colon is quoted with its brackets, single
  quotes, per the quoting rules: `Dir:1:'[a:b]'`.
- **A missing entry reads `null`,** as on a type.
- Whether an entry is subscribable follows its get, by the rule for functions
  (`investigate-subscribability-as-a-function-property`); details later.

## Built-ins

List, Map and Dir behave as if they declared `[]`. A List takes an Integer index, from 0; out of
range reads `null`. A Dir is a host actor answering at its entries' addresses: `tickets[k]` is
the entry's `File[C]` typed address, and `tickets[k] <- v` creates or replaces the file
(`dir-of-c-is-a-keyed-collection-of-files`). Element writes on List and Map, and `[]` through a
view, are later work.

## Considered

- **`[] = (key Integer) = …` and `set [] = (c, key, val) -> …`:** one param list mixes the key
  with the value. The bracket-name form puts each where the call writes it.
- **A bare key token, `Dir:1:slug`:** collides with the actor's member names and instance IDs,
  since public names carry no sigil on the wire.
- **A double-quoted key, `Dir:N:"slug"`:** not an Plover token: quotes are single, and only when
  required.
