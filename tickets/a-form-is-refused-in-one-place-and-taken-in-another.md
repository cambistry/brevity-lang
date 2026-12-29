---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-form-is-refused-in-one-place-and-taken-in-another
---
# Fix: a form is refused in one place and taken in another

Problem: each of these is refused, but `List()`, which compiles and fails as the actor is made
("List is not defined", js). All five are the parser's, or a pass's just after it.

```brevity
@T = () -> *{} ^ { total *Integer = 5 }
@U = @T ^ {
  @top! = { total <- total + 1 }                              \ compiles
  @inIf! = (c Boolean) -> { if (c) { total <- total + 1 } }   \ "Cannot set 'total'"; base::total alike
}

xs *List[Text] = []
@as! = (v Text | null) -> {
  xs.append!(v as Text)                    \ "Expected RPAREN, got KEYWORD 'as'"; f(v as Text) compiles
  return xs
}

ys *List[Integer] = List()                 \ Map() is taken

c *Integer = 0
bump! = (x Integer) -> { c <- x }
f! = () -> bump!(1)                        \ "'f!' returns self…"; `{ bump!(1) }` compiles

cs *() => self = () -> { c <- 1 }          \ "Function signature requires explicit return annotation"
cd *() => . = () -> { c <- 1 }             \ "'=>' is only for signatures"
cu *() => () = () -> { c <- 1 }            \ "Expected type name, got end of input"
```

## Expect

1. **An inherited cell is written in an `if` block as at a function's top level,** the base layer's cell.
   `lowerInheritedBlockCells` (src/singleton_classes.js) visits a `SetStatement` only where its walk
   reaches it. `fix-a-file-binding-written-in-an-if-block-is-refused` (Inbox) is the same refusal of a
   `File` binding: check whether one path refuses both, and close it here if so.
2. **A cell's dot call reads its args as any call's are:** `xs.append!(v as Text)`,
   `m.put!(k, v as Text)`.
3. **`List()` is the empty List,** as `Map()` is the empty Map (src/parser.js lowers it;
   notes/map-and-collection-literals-2026-12-26.md), typed as `[]` is, and refused where `[]` is.
4. **An expression body of a `!` function is settled as a braced body of that one line,** at file level
   and in a body alike (`namedClause`, src/parser.js; `settleTail`, src/writer_body.js).
5. **A cell of a writing function's type takes a lambda as a param of it does,** and is called through:
   - `=> self`: a literal with no reply type takes the slot's (`getFunctionLiteralSignature`).
   - `=> .`: read as the cell's type; the type-or-value lookahead misses a `.` reply.
   - `=> ()`: the type's text is re-parsed (`parseOnce`, `typeOnly`), an empty reply likely lost.
   - The `->` form of each, where there is one, still refuses a writer.

Tests: a `front` test of each, and a runtime test of each on every target, 5 beside
`functions/writing_function_slots.test.js`.

## Done

On the parent's branch, `t/every-name-and-call-has-its-type`, as its own commit.

1. src/parser.js: the parse-time "only '*Type' variables support '<-'" refusal is gone from every body
   parser (`parseWhileBody`, `parseRepeatStatement`, `parseFunctionBody`, a lineal `if`'s line,
   `<-` as an expression). Whether a write's target is a cell is decided once, by its binding
   (`refuseNonCellSets`, src/validate.js), as a body's top already was; the `&Type` param's diagnostic
   stays. An inherited cell, `base::total`, a `File` binding and a held actor's `set` are written in an
   `if` block as at the top. `fix-a-file-binding-written-in-an-if-block-is-refused` (Inbox) is this same
   refusal, closed here: `file.fs.test.js` writes a File in an `if` block. Two `set.front` tests that
   asserted the refusal of a held actor's `b <- v` in an `if` block and a lambda now assert its `set`,
   as at the top (`lowerPointerWrites`).
2. src/parser.js: a cell's method args (List, Map, Blob, Text, grapheme Text, Math) are read as any
   call's, `as` included (`parseArgValue`).
   Found probing: a cell's `!` method in an `if` block (`if (c) { xs.append!(v) }`) was a value, not the
   cell's write (`'@go!' never writes`), on `main` too. `parseFunctionBody` lowers it as `parseBody` does
   (`pushLine`).
3. src/parser.js: `List()` is `[]`, beside `Map()`; refused where `[]` is, with `[]`'s message.
4. src/writer_body.js `settleTail`: a writer's expression body (one plain field, `tailValue`) is settled
   as its line, so `f! = () -> bump!(1)` is `{ bump!(1) }`; a pure value there is refused as before.
5. src/parser.js: a literal with no reply type takes its slot's (`getFunctionLiteralSignature`, by
   `replyText`, which `replyTypeText` now reads); `.` ends a function type's reply in the type-or-value
   lookahead (`typeLength`); an empty `()` reply flowed into a literal is written `()`. Each `->` form
   still refuses a writer.

Tests: `__tests__/front/syntax/a_form_alike_everywhere.front.test.js` (each case's tree);
`__tests__/syntax/a_form_alike_everywhere.test.js` (1 to 4 and the `!` method in an `if`, every target);
`__tests__/functions/writing_function_slot_replies.test.js` (5, every target).

### Probed

Each shape run, js / erlang / rust; the three agreed in every row. ✓ the reply expected; ✗ refused.

| Shape | `main` | branch |
|---|---|---|
| inherited cell written in an `else` branch | ✗ `Cannot set 'total'` | ✓ |
| inherited cell written in a `repeat while` block | ✗ the same | ✓ |
| own cell written in an `if` block | ✓ | ✓ |
| `xs.append!(v as Text)` in a class's function | ✗ `got KEYWORD 'as'` | ✓ |
| `xs.append!(v as Text)` in an `if` block | ✗ the same; past it, `never writes` | ✓ |
| `List()` as a class's cell | ✗ (rust: `cannot find value List`) | ✓ |
| `List()` as an arg of a `List[Integer]` param | ✗ | ✓ |
| `ys <- List()` | ✗ | ✓ |
| a class's `@run! = () -> bump!(4)` | ✗ `returns self` | ✓ |
| `g *() => self = () -> bump!(9)`, called | ✗ `explicit return annotation` | ✓ |
| a `=> self` cell set again, called | ✗ the same | ✓ |
| a local `=> self` cell | ✗ the same | ✓ |
| a `() => .` param given a lambda | ✓ | ✓ |
| a typed bind `f! () => () = …` | ✗ `Expected type name` | ✓ |

Not probed: a `for` loop's block (no form for one found); a remote's inherited cell.

## Merged from

- `fix-a-cell-a-class-block-inherits-written-in-an-if-block-is-refused`
- `as-is-refused-in-a-cell-s-dot-call-args`
- `list-is-not-defined-at-run-time`
- `a-file-level-writer-written-as-an-expression-replying-a-writer-s-call-is-refused`
- `a-cell-typed-to-a-writer-replying-self-silent-or-nothing-takes-no-lambda`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
