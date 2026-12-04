---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/c9320694c20b81d410b857aef35acdc696cbcbf3
---
# Fix: a typed value's Text fields go on the wire unescaped (js)

Found in `fix-a-typed-value-s-text-fields-arrive-escaped`. On the wire a Text's `\` is `\\` and
its `#<` is `\#<` (`notes/opre-text-and-addresses-2026-11-27.md`). A typed value's Text fields
aren't escaped going out, nor unescaped coming in:

```brevity
type Note(title: Text)
@make = (t Text) -> Note(title: t)
```

`@make` sent the Text `a\b #<c` (on the wire `'a\\\\b \\#<c'`) replies
`re: [[{ title: 'a\\b #<c' }]], ty: [':Note']`: the title plain, a bare `#<` in it, which an
address translation can take for an address. The tickets actor's `Ticket`s reach the board's
view the same way; it's consistent both ways, so nothing shows until a field holds `#<`.

`_bv_text_map` passes a type's name (`':Note'`) through, so `_bv_to_wire` and `_bv_from_wire`
are where a typed value's fields would be walked by its declaration's field types. Check erlang
and rust, which may escape them already; a test of a typed value with a Text field holding `\`
and `#<`, out and in, on every target.
