---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/c980d033a2abf041b942b1feefedb9d77e8dc48f
---
# Live text: `{{ }}` in `""` literals and `=` fenced text, and `&Text` slots

Split from `for-reactive-text-interpolation-beyond-element-content` (its step 2), which landed
step 1, quoted attribute values. Design: `notes/live-text-holes-2026-12-05.md`; the decisions
are the user's, 2026-12-05.

**Want:**
- A `""` literal or `=` fenced text with a `{{ expr }}` hole is a live `&Text`: one hole makes
  the whole string live; `#{ }` parts are read once. A `-` fence stays raw.
- `\{{` writes a literal `{{` in a `""` literal (today `\{` is an invalid escape there); an
  unclosed `{{` is an error. A hole's expression is lexed as an expression (`{{ "}}" }}`).
- A `&Text` slot (a param, an element's content or attribute) subscribes to it.
- Coercing a `&Text` value to `Text` reads it once (a copy). A live literal written where
  `Text` (or `*Text`) is declared is a compile error.
- `@template = -> "intro {{ pl }}"` replies a live `&Text`; a `&Text` slot subscribes to it.
- `<style>` children take `&Text` as any element's children do.
- The migration: scan the repo for `{{` in `""` literals and `=` fences, and write `\{{`.

**Found while splitting:** a closure passed to a class's `&Text` param fails on js today
(`Watcher({ "n=#{ @n }" })` with `Watcher = *(t &Text) -> { sub t, … }`: `Cannot read
properties of undefined (reading 'receive')` in the class's init). A live string is that
closure, so this is the first thing to fix.

**Tests,** on js, erlang and rust: a live string updates its subscriber when its source
changes; a live literal in a `Text` slot is an error; a `&Text` value coerced to `Text` reads
once; `\{{` is a literal; a `#{ }`/`{{ }}` mix.

## Split (2026-12-05)

This ticket lands a live string where text is live: an element's content or attribute, or a
name bound to it (read once as `Text`); anywhere else it is refused. Live text as a value
(a function's reply, a class's or a function's `&Text` param, a join) is
`live-text-as-a-value`, in Queued, with what was found for it. The class-param crash in
**Found while splitting** is a `&Text` value case, and moves there.
