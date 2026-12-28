# An element's content takes its form from its type (2026-12-27)

Supersedes, for element content, notes/scoped-styles-2026-11-09.md "Decided (2026-11-10)": a
lone `{` or `}` in content is literal text. Keeps notes/live-text-holes-2026-12-05.md: `{{ }}` is
live text wherever text is written, `#{ }` the snapshot.

Amended by `a-fence-is-text-only-where-a-value-is-asked-for-2026-12-27.md`: a slot may hold
only a comment.

## Decision

The normal behaviour of Brevity's XML is that a single brace breaks out into code. The exception
is an element whose content is a piece of text, and that is the element's type, not a list of
tags: the children slot of its constructor, in the document of the service it's taken from.

- **An element whose children are a List** (HTML's mixed elements: `div`, `p`, `ul`, `pre`,
  `code`, …), or whose type declares no children: its content is a List of nodes.
  - `{ expr }` is a node slot. Its value is a Text, an element, or a List of them, checked against
    the element's children type (HTML's: `List[Text | Element]`); any other value is refused,
    and goes in as text, `{{ … }}`.
  - It's made where the element is, so it reads what's in scope there:
    `<ul>{ over(xs) (x Text) -> <li>{ x }</li> }</ul>`. One that reads a cell is a hole of its
    own, followed live: its nodes are replaced whole.
  - A literal `{` is `\{`, so a literal `{{` is `\{\{`: `\{{` is a `{` and then a slot. A lone `}` is text.
  - `{{ expr }}` is live text: an element or a List in one is refused.
- **An element whose children are one Text** (HTML's raw and escapable raw text: `style`,
  `textarea`; `script` and `title` when declared): a List can't be passed there, only a Text or a
  live Text's address. So the service follows the field whole and replaces it whole, and the
  articulation into runs and holes is the calling actor's. To it the content is a piece of text,
  by text's rules: a lone brace literal (CSS reads as CSS), `#{ }` a splice, `{{ }}` a live hole.
  Content whose holes read no cell is made once; one that reads a cell is one hole replying the
  whole text. That is what `{{ }}` means here: a hole in a text, filled where the text is made.

## Reasons

- `{ }` reads as React programmers expect, and makes iteration in a template plain. The cost is
  the escape for a literal brace in mixed content, which JSX pays too.
- Tying text-only content to the children type puts no syntax in a service's document: it
  declares HTML's content model, which it needs anyway to type `$new`. Any service with a
  text-only element behaves the same, with nothing extra.
- A per-tag override (a flag on an element choosing its hole syntax) was turned down: the same
  idea with a knob, which the 2026-11-10 decision refused.
- `<pre>` and `<code>` are mixed in HTML (they hold `<span>`s, a highlighter's tokens), so a code
  sample in them writes `\{`.

## Built so

- The lexer reads each element's content both ways, as text and as nodes; the parser chooses by
  the element's type, from the services' documents it's given (`remotes`). Content read without
  the document is nodes, and a text-only element read so is refused at validation, asking for it.
- The element's end is its close tag as text finds it, as HTML's raw text ends at the first
  `</style>`: a slot whose string holds the element's own close tag doesn't parse.

## Open

- The text-only field's name: `children` holding one Text (taken), or `text`.
- A quoted attribute with `{{ }}` is one Text too, but its parts are joined by the HTML run time
  (`applyDomAttributes`), which by this rule is the caller's.
