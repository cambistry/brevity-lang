---
created: 2026-11-11
---
# {{ }} for reactive text interpolation beyond element content

**Today:**

- {{ expr }} is the reactive hole only in an element body, e.g. <p>Count: {{ @count }}</p>. It makes a closure child, and the consumer subscribes to it.
- Attributes are whole-field: a quoted literal, or a single { expr } as the entire value (class={ @kls }). They can't mix text and interpolation.
- Double-quoted strings have only the snapshot form #{ expr }, evaluated once. A { in them is literal, and single-quoted strings are raw.

**Want:** a {{ }} hole anywhere text is written makes that text live. That includes element bodies (done), quoted attribute values and double-quoted string literals. It needs no new runtime mechanism: a live string is the existing closure child, written as string syntax.

```
<div class="box {{ @color }}">…</div>
<p title="Hi {{ @name }}">…</p>
@label = "Count: {{ @count }}"
badge(text: "{{ @n }} new")
```

**Want (semantics):**

- "color: {{ @c }}" desugars to roughly () -> "color: " + @c. One hole makes the whole string live.
- Joining a live string with a static one gives a live string.
- #{ } stays the snapshot form everywhere, and a string can mix the two ("#{ a } / {{ b }}"). Snapshot parts are evaluated once, when the string is made.

**Want (type):** a live string is &Text, a read-only reference to a value that changes (see the capability sigils notes; check against their current version).

- A slot or parameter declared &Text subscribes, using multi-re, so the first reply is the initial value.
- Passing a live string to a plain Text slot is a compile error, not a silent snapshot. To take the current value, write an explicit read.
- Manifest slots declare which they accept, e.g. HTML class: Text | &Text and <div> children: List of (Text | &Text).

**Suggested order:**

1. Quoted attribute values, <p title="Hi {{ @name }}">. Consumers already subscribe to whole-field { } attributes, so this follows the same path, and the lexer can reuse the content-{{ }} scanner.
1. Double-quoted string literals that are bound or passed to an &Text slot, including the Text-slot compile error.
1. A published derived cell, @label = "Count: {{ @count }}", a subscription source with no DOM involved.

**Open questions:**

- @label = "…" already reads as a handler definition. What makes it a published derived cell instead?
- Is @template = -> "intro {{ pl }}" a function that returns an &Text?
- Should <style> children accept &Text? The scope-test example relies on live CSS, but scoped-styles-2026-11-09.md proposes List of Text.
- What should a }} inside a string in the expression do ({{ "}}" }})? Today it closes the hole early.

**Today (migration hazard):** a {{ in a double-quoted string or a quoted attribute is literal text, and it would silently become a live hole. Before switching, scan existing strings and attributes for {{ and convert any literal use to {{. That is the same scanner approach used for element content.

**Tests:** for each step, on js, rust and erlang:

- a live value updates the attribute or string when its source changes
- a live string passed to a Text slot is a compile error
- {{ is a literal {{
- a #{ }/{{ }} mix works
- a derived cell's subscribers receive each new value

## Blocked

Waits on the user's decisions (2026-12-04), its open questions with my leanings. It overlaps
`reactive-holes-in-text-literals` (the string-literal half, plus `=` fenced text); question 0 is
whether they're one ticket.

0. **One ticket or two?** Leaning: one design, settled here, built in this ticket's order
   (attributes, then string literals and `=` fenced text, then a derived cell);
   `reactive-holes-in-text-literals` closed into it.
1. **A published derived cell:** `@label = "…"` reads as a handler. Leaning: a read-only
   reference cell, `@label &Text = "Count: {{ @count }}"`, by the capability sigil the type already
   names; a handler `@label = -> "…"` stays a handler.
2. **`@template = -> "intro {{ pl }}"`:** leaning: a function whose reply is the live `&Text`; a
   `&Text` slot subscribes to it, a `Text` slot is refused as for any live string.
3. **`<style>` children:** leaning: take `&Text` as any element's children do (`List of (Text |
   &Text)`), so live CSS works; `scoped-styles-2026-11-09.md` revised to match.
4. **`}}` in a string inside a hole** (`{{ "}}" }}`): leaning: the hole's expression is lexed as an
   expression, so a string in it is a string; the hole ends at the `}}` that closes it.
5. **The migration:** a literal `{{` in a string or quoted attribute is written `\{{`, as in element
   content, after a scan of the repo converts each; an unclosed `{{` is an error.

Done: nothing; no worktree. Next: with the answers here, step 1 (quoted attribute values) on js,
erlang and rust, then steps 2 and 3, each with its tests.
