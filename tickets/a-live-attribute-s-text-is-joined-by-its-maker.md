---
title: "A live attribute's text is joined by its maker"
status: todo
created: 2026-12-27
---
# A live attribute's text should be joined by its maker

Follow-up of `a-list-of-elements-should-be-a-template-s-children`
(notes/element-content-by-type-2026-12-27.md).

Today: a quoted attribute value is one Text. With a `{{ }}` hole in it, the template sends its parts
(its text, each `#{ }` read once, each hole's address) and the HTML run time subscribes to each hole
and joins them (`applyDomAttributes`, src/codegen/browser/runtime.js; the `parts` value in
src/extract_passes.js).

Expect: by the rule a text-only element's content now follows, a field the service takes as one Text
is followed whole: the text is the maker's to build, `{{ }}` holes in a text filled where the text
is made, and the service subscribes to the one Text.

```brevity
colour *Text = "red"
el = <div class="box {{ colour }}">x</div>
```

Done when: a live attribute's value goes as one Text or one hole replying the whole text, the
run time joins no parts, and the same rule's limits hold as for a text-only element's content
(a live text reads only its actor's state; a `#{ }` of a cell in one is refused), or the user
decides attributes keep their parts.

Decide: the limits are the open part. Today an element made in a function has `class="#{t} {{ c }}"`
with `t` a param working, its `#{ }` read as it's made. Rebuilt whole in one hole, that can't read
`t`. Whether that's refused, as it is for content, or attributes keep their parts for it, is the
user's.
