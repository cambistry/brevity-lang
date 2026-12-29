---
created: 2026-12-05
---
# Add generic types and classes, written in the language

The idea (the user, 2026-12-05): types composed over other types are one pattern with two kinds:
- **become:** a wrapper reads as the type it wraps (`File` becomes its view type; `self as Text`
  in `file-views-and-codecs-2026-11-27.md`);
- **shape:** a view gives the data another form (`Lines` over Text; `TicketFile`'s get/put views,
  `type-views-get-and-put-2026-11-28.md`).

It would lead to signatures and verification as wrapper types, `Signed[T]` / `Verified[T]`, that
coerce to `T` for process children concerned only with the payload, keeping that overhead out of
their way. GraphemeText over Text is the same thing (`grapheme-text-as-a-view-type-over-text`).

Expect: a syntax for generics, so they compose in the language directly:

```brevity
type Container[T](params)        // a type
G = *[T](params) {}              // a class
```

Today: built-ins take params (`List[T]`); no user type does yet.

Already sketched (not implemented): `type Markdown[M](Text) { FrontMatter as M = … }` and its
use as `File[Lines](…)` / `Dir[Lines](…)` in `file-views-and-codecs-2026-11-27.md`;
`type-namespaces-2026-11-25.md` leaves open how a parameterized type's functions name `T`
(`type Pair[T] (a T, b T) { swap = (p Pair[T]) -> … }`). The class form `*[T](params)` is new.

To settle: how `T` is named inside the body; how an application (`Signed[Order]`) is checked
and tagged on the wire; how "become" (coercion to `T`) and "shape" (views) are declared for a
generic; whether `T` can be inferred at construction.
