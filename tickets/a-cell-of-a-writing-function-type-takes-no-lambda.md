---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-cell-of-a-writing-function-type-takes-no-lambda
---
# A cell of a writing function type takes no lambda

Follow-up of `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param` (accepted
2026-12-20). On `main` (81e3ba5e3) and that branch alike.

```brevity
c *Integer = 0
cw *() => (Integer) = () -> {
  c <- 1
  return 2
}
```

Refused: "function signature mismatch: expected () => (Integer), got () -> (Integer)". Written
`() => { … }`: "'=>' is only for signatures — a function body's arrow is '->'". So no lambda
fits a cell typed to a writing function.

Decided 2026-12-19 (that ticket): a lambda's writes claim is read from its body's effects,
whatever arrow it's written with. The match against the cell's type still reads the arrow.

## Want

- A lambda whose body writes fits a `=>` slot (a cell, a param, a typed bind) and one that
  doesn't write fits `->`; a writing one given to a `->` slot is refused. Tests on every target,
  the cell's lambda called through it.

## Done

A slot of a function type takes a lambda by what its body does, whatever its arrow. This covers a
cell (its first value and each write to it), a param (as before) and a typed bind.

- `src/parser.js` `checkFunctionSignature`: a literal's profile is matched with the slot's own
  arrow read as the literal's (`readingArrow`, the top-level arrow only, not a param's).
- `src/effects.js`:
  - The param rule is now `checkSlot`, shared by params, cells (`checkCell`, at a cell's first
    value and at `cw <- …`) and a `->` typed bind. A `=>` slot holds its lambda to a `!`
    function's rules (`settleWritingSlot`); a `->` slot refuses one that writes ("Its type would
    need '=>'").
  - A call through a `=>` cell writes, as one through a `=>` param does.
  - A cell's first value, checked from the file's body (whose walk holds its cells local), counts
    a write to a cell as a write.
  - `settleWritingSlot` takes a lambda written as an expression as a braced body of that line,
    returning it where the slot wants a value (`cq *() => (Integer) = () -> 7`).
- Test: `functions/writing_function_slots.test.js`.
  - Runtime, on js, erlang, rust and browser: a `=>` cell holding a writer, called twice
    (`10`, `20`), and holding a reader (`7`); the cell set to another writer (`101`); a `->` cell
    (`2`, `100`); a `=>` typed bind `f!` (`5`).
  - Compile: a writer refused as a `->` cell's first value, in a `->` cell's set, and in a `->`
    typed bind; a call through a `=>` cell from a handler not named `!`; a lambda falling off the
    end in a `=> (Integer)` cell.

### Probed

Compiled on js. The runtime rows ran on js, erlang, rust and browser through the test.

| shape | `main` | branch |
|---|---|---|
| `cw *() => (Integer) = () -> { c <- 1  return 2 }`, called in `@h!` (the ticket's) | refused: signature mismatch | compiles; replies as written (runtime) |
| the same, called in `@h` | refused: signature mismatch | refused: `'@h' writes (cw(…))` |
| `cw *() => (Integer) = () -> 2` | refused: signature mismatch | compiles; `7` (runtime) |
| `cw *() => (Integer) = () -> { c <- 1 }` | refused: signature mismatch | refused: falls off the end |
| `cw <- () -> { c <- 100  return c + 1 }` | refused (the cell's first value) | compiles; `101` (runtime) |
| `cr *() -> (Integer) = () -> { c <- 1  return 2 }` | compiles | refused: `Its type would need '=>'` |
| `cr <- ` a writer, in `@h!` | compiles | refused, the same |
| `cr *() -> (Integer) = () -> 2` | compiles | compiles; `2` (runtime) |
| `f! () => (Integer) = ` a writer, in a body | refused: signature mismatch | compiles; `5` (runtime) |
| `f! () => (Integer) = () -> 2` | refused: signature mismatch | refused: `'f!' never writes` (the name's rule) |
| `f! () -> (Integer) = ` a writer | compiles | refused: `Its type would need '=>'` |
| `f () -> (Integer) = () -> 2` | compiles | compiles |
| a param `(f () -> (Integer))` given a writer | refused: read-only | refused, the same |
| a param `(f () => (Integer))` of `g! … : Integer`, given a writer or a reader | compiles | compiles |
| a cell of a higher-order type, `ap *(f: (Integer) => (Integer)) -> (Integer) = (f: …) : Integer -> 1` | refused: malformed literal signature | the same; filed `a-lambda-in-a-cell-of-a-higher-order-function-type-is-refused` (Exterminate) |

Not probed: a class's cell, a `=> self` or `=> .` cell. The js project is green (390 suites).

## Sent back from review (2026-12-20)

A `=>` cell takes a writing lambda, every target. Three gaps:

1. A file-level typed bind of a writing type compiles but builds invalid js and erlang:
   `f! () => (Integer) = () -> { bump!(6); return c }`: js SyntaxError (`#b_f!`), erlang .erl
   syntax error; rust replies 6. (In a body: 6 on js and erlang.)
2. A `=>` cell given bare to a `->` param makes a reading handler write:

   ```brevity
   ar = (k () -> (Integer)) : Integer -> k()
   @hidden = { return ar(cw) }
   ```

   `c` goes 10 → 11 on every target. `ar(&k)` of a `=>` param is refused ("'&k' writes"), main and
   branch.
3. Cells typed `=> self`, `=> .` and `=> ()` still take no lambda (params of those types do), and
   nothing is filed.

Steps:
1. Valid js and erlang for a file-level `!` typed bind of `=>` type; a runtime test, every target.
2. Refuse a `=>` cell (any `=>` name) given to a `->` slot, as `&k` is; a compile test, `cr <- k` of
   a `=>` param included.
3. `=> self`, `=> .`, `=> ()` cells take a lambda, with runtime tests; or file it and name it here.

### Answered (2026-12-22)

Rebased onto `main` (af01473c2). Conflicts in src/effects.js (main's `writesCell` beside this
branch's `checkCell`) and src/parser.js (main's `replyTypeText` beside `readingArrow`): both kept.

1. **A file-level `!` typed bind of `=>` type:** its field was `#b_f!` on js and its state atom
   `state_b_f!` on erlang, both invalid. A `!` in a name is `$` in a js field (`stateKey`) and
   `@` in an erlang atom (`erlStateKey`); no Brevity name holds `$` or ends `@`, so neither meets
   another. Runtime test `@fileBound!` (6), every target.
2. **A writing name given bare to a `->` slot** is refused as `&k` is (src/effects.js
   `checkSlot`): a `=>` param (`refWrites`) or a `=>` cell. "'ar' takes a read-only function
   here, but 'cw' writes. Its param type would need '=>'". Compile tests: `ar(cw)`, `cr <- cw`,
   `cr <- k` of a `=>` param.
3. **`=> self`, `=> .`, `=> ()` cells:** three separate parser faults, filed
   `a-cell-typed-to-a-writer-replying-self-silent-or-nothing-takes-no-lambda` (To Do), each
   diagnosed there.

Green on js, erlang, rust and browser (`writing_function_slots`, `lambda_writes_claim`); the js
project green (10013). Squashed to one commit.

#### Probed (2026-12-22)

Compiled with the js target (effects is shared); runtime rows ran on every target through the
test. On `main` (af01473c2) a `=>` cell takes no lambda at all, so every row with one is refused
there with "function signature mismatch".

| shape | `main` | branch |
|---|---|---|
| `fileBound! () => (Integer) = …` at file level, called | refused (signature) | 6, every target |
| `ar(cw)`, `cw` a `=>` cell, `ar` a `->` param (the review's) | refused (signature) | refused, "'cw' writes" |
| `cr <- cw` | refused (signature) | refused, "'cw' writes" |
| `cr <- k`, `k` a `=>` param | refused (signature) | refused, "'k' writes" |
| `ar(k)`, `k` a `=>` param, bare | refused | refused, "use &k" (as before) |
| `ar(cr)`, a `->` cell to a `->` param | refused (signature) | compiles |
| `aw(cw)`, `aw(cr)`, to a `=>` param | refused (signature) | compile |
