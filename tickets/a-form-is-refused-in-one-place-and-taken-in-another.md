---
created: 2026-12-29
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

## Merged from

- `fix-a-cell-a-class-block-inherits-written-in-an-if-block-is-refused`
- `as-is-refused-in-a-cell-s-dot-call-args`
- `list-is-not-defined-at-run-time`
- `a-file-level-writer-written-as-an-expression-replying-a-writer-s-call-is-refused`
- `a-cell-typed-to-a-writer-replying-self-silent-or-nothing-takes-no-lambda`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
