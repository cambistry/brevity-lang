# A fence is text only where a value is asked for (2026-12-27)

Decided with the user. Supersedes, in `comments-and-fenced-text-2026-12-02.md`: "A fence that does
not start its line is text"; "A multi-line comment cannot start mid-line", for a fence straight after
`{`; and "Inside brackets … a fence that starts a line there is a comment". Amends, in
`element-content-by-type-2026-12-27.md`: a node slot may hold only a comment. The rest of both stands.

## Decision

**Where a statement could go, a fence is a comment. Where only a value could go, it is text.**

- Statements go at the top level and in `{ }`, a body's tail included.
- Only a value goes directly in `[ ]` or `( )`; after `=` or an operator that owes one, on the same
  line or the line before; and after `->` or `return` on the same line.

The innermost bracket decides: a fence in a `{ }` inside a `( )` is a comment.

```brevity
RAW =
----------------
text
----------------

TEXTS = [
  ---
  text
  ---
  ---
  text
  ---
]

@sample = {
  return (
    ---
    text
    ---
  )
}

@early! = (done Boolean) -> {
  if (done) {
    return
    ---
    a comment: the `return` is finished
    ---
  }
  n <- n + 1
  ---
  a comment: a lecture at the bottom of a function is not its reply
  ---
}
```

- **An implicit return never takes a fence.** A body's tail is where a statement could go.
- **Raw text as a braced body's reply is written with `return`:** `return ---`, or in its parens.
- **A slot holding only a comment makes no nodes:** `<code>{ \\ note \\ }</code>`, or a fence in the
  braces. This is markup's comment form.
- **A function's body holding only a comment is refused,** as empty braces are
  (`map-and-collection-literals-2026-12-26.md`).
- **The rule is for code. An element's content is already text,** so a line of dashes there, outside
  `{ }`, is dashes, and is shown.
- **A comment's text is never read as code,** in a slot as anywhere: a `'`, a `}` or the element's own
  close tag in one ends nothing.

Raw text in markup needs no form of its own: a single-quoted string is raw
(`<code>{ '<p>shown as written</p>' }</code>`), and a block is bound to a name (`sample = ---`) and
put in by it (`{ sample }`).

## Reasons

- **A fence comment annotates a whole function, or a section of a long document.** It isn't meant for
  an aside in the middle of a data structure, so in brackets a fence is an item, and a comment there
  is `\`.
- **The tail is the exception worth stating:** a person may well end a function with a long comment.
- **A comment taken for text is published.** `{ --- … --- }` is what JSX's `{/* … */}` leads a person
  to write; as text it goes on the page, or out as the function's reply. Text taken for a comment is
  only missing, and is noticed.
- **`=` with the fence below it stays text.** It plainly asks for a value, and it lets the two fences
  balance. "A fence that starts its line is always a comment" was turned down for this.
- **An error for `{ ---`** was turned down: a comment is what is meant there.

## Accepted

- A fence meant as a comment inside `[ ]` or `( )` is an item: a `List[Text]` gains one.
- `'a' +` with a fence under it is text, even where a comment was meant: the operator asked.
- A page that loads `.bv` source and compiles it in the browser serves its comments with it.

## Open

- A string in a slot that holds the element's own close tag (`<code>{ 'a </code> b' }</code>`) doesn't
  parse (`element-content-by-type-2026-12-27.md`, "Built so"). Whether a mixed element's end should
  skip strings, leaving HTML's raw-text rule to text-only elements.
