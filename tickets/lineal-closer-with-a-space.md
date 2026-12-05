---
created: 2026-12-02
---
# Consider lineal closer with a space: `end get`, `end @get`, `end #get`

Follows `lineal-rework`, which closes a `-->` body with `end` and the binding's name written
against it: `end#parse` for `parse`, `end#helper` for `#helper`, `end@get` or `end#@get` for
`@get`.

Consider instead `end` then a space and the name with its own sigil, so the closer reads as the
binding does:

```
end get     \ protected
end @get    \ public
end #get    \ private
```

with optional parens: `end(get)`, `end(@get)`, `end(#get)`.

Decide: whether it replaces the `end#name` forms or stands beside them; how `end` followed by a
name on the same line stays unambiguous with a statement (`end` is a keyword only there); and
what `end#label` for labelled constructs (`#label if …`) becomes.

Decision: would replace old forms.

Leaning: no bare `end`.
