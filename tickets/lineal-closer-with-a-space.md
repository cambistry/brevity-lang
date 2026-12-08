---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/compare/main...t/lineal-closer-with-a-space
---
# Lineal closer used  space instead of #: `end get`, `end @get`, `end #get`

Follows `lineal-rework`, which closes a `-->` body with `end` and the binding's name written
against it: `end#parse` for `parse`, `end#helper` for `#helper`, `end@get` or `end#@get` for
`@get`.

The closer reads as the binding does:

```
end get     \ protected
end @get    \ public
end #get    \ private
```

with optional parens: `end(get)`, `end(@get)`, `end(#get)`.

Decision: it replaces the `end#name` forms; Q: how `end` followed by a
name on the same line stays unambiguous with a statement (`end` is a keyword only there); and
what `end#label` for labelled constructs (`#label if …`) becomes. A: no bare `end`.

Decision: would replace old forms.
