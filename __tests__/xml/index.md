# XML Surface

LLM orientation: this directory covers XML-like class-call syntax and text interpolation. Browser/HTML behavior has its own docs under `html/` and `browser/`.

## Tags

XML tags construct via class calls:

```brevity
node = <Tag attr="value" />
pane = <@Pane title="shared" />
```

A tag takes the same names a construction does: `<Tag … />` is `Tag(…)`, and `<@Pane … />` constructs the public class `@Pane`, as `@Pane(…)` does.

Tested behavior includes:

- string attributes
- expression attributes
- mixed string and expression attributes
- no-attribute tags
- nested tags
- optional params with defaults
- equivalence between XML tag syntax and function call syntax

Classes with positional params are rejected for this XML attribute style; attributes map to named params.

## Text Interpolation

`#{expr}` creates a string interpolation child.

`{{expr}}` remains a separate reactive child unless it can be collapsed based on the tested AST/type rules.

A quoted attribute value of an element is the same text: `class="box {{ color }}"`. A `{{ }}` hole makes the value live text: its parts, as children are, its text (each `#{ }` read as the element is made, even of a cell that changes) and each hole, which the host subscribes to and joins; one hole and nothing else is that hole. Without one, its `#{ }` splices are read once, as the element is made. An event handler (`on…`) takes `{ … }`, never a quoted value with holes.

A hole's expression is lexed as an expression: a string in it is a string, so `{{ "}}" + x }}` closes at its last `}}`.

Escapes are limited. Tested valid escapes include literal backslash, literal `{`, and literal `#{`. Invalid escapes such as `\n`, `\t`, and trailing lone backslash are rejected.

## Test Files

Also tested here, each file by its first `describe`:

- [`attribute_holes.test.js`](attribute_holes.test.js): a hole in a quoted attribute value
- [`class_reactive_hole.test.js`](class_reactive_hole.test.js): a reactive hole in an element a class instance's function makes
- [`service_agnostic_template.test.js`](service_agnostic_template.test.js): service-agnostic templating — `$new` routes to the imported service
- [`tags.test.js`](tags.test.js): XML tags — compilation
- [`text_interpolation.test.js`](text_interpolation.test.js): XML text interpolation — lex + parse + AST shape

## LLM Rules

- Use XML tags only for class-like elements with named attributes.
- Use `#{expr}` for text interpolation.
- Use `{{expr}}` for reactive child positions and live attribute values.
- Keep examples close to existing XML tests.
