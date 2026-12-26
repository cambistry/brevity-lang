# Syntax

LLM orientation: this directory covers comments, trailing blocks, and small syntax smoke tests.

## Comments

`\` followed by a space or the end of the line comments out the rest of the line. `\\ … \\` is an inline comment, closed on the line it opens on. It opens on a run of two or more `\` and closes on a run of exactly as many, so a longer run holds a shorter one:

```brevity
\ a line comment
total = a + b   \ to the end of the line
fn = (a Integer) -> a * zed \\ inline \\
path = f(a \\\ was "C:\\dir" \\\ , b)
```

`\` followed by anything else is a compile error. Inside a `""` string or `=` fenced text, `\\` is the escape for one `\` and opens no comment: `"a \\ b \\ c"` is `a \ b \ c`.

A fence is a line of nothing but `-` or nothing but `=`, three or more. One that starts a line opens a block comment, unless the line before owes a value: then, as anywhere a value is expected, it is fenced text ([Core Types](../core_types/index.md)).

```brevity
---
ignored source
---

===
A section, or a warning.
===
```

A comment closes on a fence of its kind and exactly its opener's length, so it can hold a shorter or longer fence of its kind. Each kind can hold the other. A block comment is raw: its lines are not read, so `#{…}` and `\x` in one are never errors. One that never closes is a compile error.

A lineal body runs on past a blank line, or a line holding only `\`, to its `end`. A comment between a lineal function's params is transparent.

## Trailing Blocks

Trailing blocks are appended as positional function arguments:

```brevity
result Integer = double(5) (x Integer) -> x * 2
```

They can follow normal positional/named arguments:

```brevity
result Integer = test(3, label: "hi") (n Integer) -> n + 1
```

Multiple trailing blocks are appended in order:

```brevity
result Integer = both() (x Integer) -> { x + 1 } (x Integer) -> { x * 10 }
```

A trailing block may start on the next line:

```brevity
result Integer = double(5)
  (x Integer) -> {
    return x * 2
  }
```

## Names

Every name in value position is bound, or the compile fails with `'x' is not defined (line N)`. A local is bound from its line on. A cell, a function, a class, a type and a `use` binding are bound everywhere in their scope, so a function may call one declared below it. A class reaches the names of the actors it's declared in. A param or binding shadows a builtin namespace (`(Math Integer)`).

When a bare name is unbound but its other form is bound, the message names it: `'a' isn't in scope — the published cell is '@a'`, `the public function is '@h'`, `the function is '#h'`, or `the silent 'fire.' is called 'fire(…)...'`.

## Type names

Every name in type position is a type, or the compile fails with `'X' is not a type`: in annotations, params, returns, cell types, inside `List[…]`, in unions, in function types (not their field names), in `::` paths, constructor profiles and documents written in the file. A type is a builtin, a `term` the file declares, a class (a writing class `W!` types its actors `W`), `class`, an actor a dependency injects, or a type or class a dependency's document declares, bare or through it (`Svc::Point`). With no document there is nothing to reach `Svc::Point` through.

## `use`

The file actor is a singleton, built once at load. It needs no header: it declares its DI with `use`, anywhere in the file. A `use` in an inner scope is still the file's entry, but its name binds only in that scope:

```brevity
use Remote = "Remote"

@fetch = (url: Text) -->
  :response Text = Remote.get(:url)
  return :response
end @fetch
```

The call to `Remote.get(:url)` is source-level syntax for a typed Wire message to the declared dependency.

In value position, `use("source")` is the same dependency, bound by an ordinary `=` and scoped where it's written, so it works in inner scopes too:

```brevity
@fetch = (url: Text) -> {
  remote = use("Remote")
  :response Text = remote.get(:url)
  return :response
}
```

It is still hoisted into the file's manifest, one entry per source, so the manifest lists every dependency the file has.

An actor another file names comes into existence with the first message sent to it, and a `use` alone sends none. `use!` is `use` that also brings the actor into existence where it's evaluated, for a file loaded for what its body does. Both forms take it:

```brevity
use! Audit = "./audit"
@register! = { Registry.add(use!("./plugin")) }
```

It doesn't wait for the actor's body, and on an actor that exists it does nothing. A function holding one writes, so it's named `!` or `.`.

## Test Files

Also tested here, each file by its first `describe`:

- [`comments.test.js`](comments.test.js): \\ line comments
- [`file_class_grammar.test.js`](file_class_grammar.test.js): file-class header — delimited
- [`file_singleton_header.test.js`](file_singleton_header.test.js): file actor — forms
- [`keyword_names.test.js`](keyword_names.test.js): a keyword's inflected names, keys and members
- [`math.test.js`](math.test.js): math
- [`multi_line_brackets.test.js`](multi_line_brackets.test.js): line breaks in brackets
- [`mutation.test.js`](mutation.test.js): mutants of valid programs
- [`names.test.js`](names.test.js): a name is bound by
- [`reachable.test.js`](reachable.test.js): a file actor that answers nothing
- [`star.test.js`](star.test.js): class (params) -> *{...} — delimited with-params
- [`tokens_accounted.test.js`](tokens_accounted.test.js): every token is used
- [`trailing_block.test.js`](trailing_block.test.js): trailing block
- [`type_names.test.js`](type_names.test.js): a type is
- [`unexpected.test.js`](unexpected.test.js): unexpected input
- [`use.test.js`](use.test.js): use
- [`use_bang.test.js`](use_bang.test.js): use! — runtime
- [`use_expr.test.js`](use_expr.test.js): use("…") — calls reach the dependency
- [`use_factory.test.js`](use_factory.test.js): use in a factory file — instances call the dependency
- [`use_inner.test.js`](use_inner.test.js): use in inner scopes — calls reach the dependency
- [`use_name_value.test.js`](use_name_value.test.js): a use name as a value

## LLM Rules

- Use `\` for ordinary prose comments in generated examples.
- Use `---` block comments only when hiding a larger region; `===` blocks for a section's heading or a warning.
- Use trailing blocks for callback-style function arguments.
