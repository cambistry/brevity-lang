---
created: 2026-12-31
branch: t/fix-a-hole-in-an-over-lambda-gives-names-both-a-hole-and-a-function
---
# Fix: a hole in an `over` lambda gives "'@0' names both a hole and a function"

Found building the web board's cards (notes/web-board-rewrite-2026-12-31.md).

Problem:

```brevity
use document
use :p, :div = HTML
n *Integer = 3
xs *List[Integer] = [1, 2]
document.body().append!(<div>{ over(xs) (x Integer) -> <p>{{ n }}</p> }</div>)
```

fails to compile with `'@0' names both a hole and a function`. The hole reads only the actor's cell `n`.

Expect: it compiles. Each `<p>` shows `3`, and each replays to `4` when `n` is written. On every target.

Also, with no hole at all in the lambda: a function whose body is a template with an `over` slot, beside a slot at the file's level, gives the same error.

```brevity
use document
use :div, :nav = HTML
xs *List[Integer] = [1]
document.body().append!(bar())
document.body().append!(<div>{ over(xs) (x Integer) -> <div>#{x}</div> }</div>)
bar = () -> <nav>{ over(xs) (x Integer) -> <div>#{x}</div> }</nav>
```

In `src/fn_arms.js` `markActor`, a lifted `@0` the walk doesn't reach keeps `:@0` from its name (`closures.get(f.name) ?? ':' + f.name`), and the walk numbers the file's own slot `:@0` too. Either alone compiles, and so does `bar` bound as a value.

## Done

- **The collision** (`src/fn_arms.js`, `markActor`): the `over` slot is lifted as a hole (`@1`), and the `{{ n }}` in its function as another (`@0`), referenced only from `@1`'s body. The lifted functions were walked in declaration order, so `@0` was named from its own name (`:@0`) before `@1`'s body, which holds its reference, had been walked. `@1` was then renamed to its place `@0`, the same name. Each lifted function is now walked once the walk has reached it, and one it never reaches is walked last, at its own name. The hole is at its place in the `over`'s function, `:@0:@0:@0`, and every element the function makes holds it.
- **The second case** (`bar()` beside a file-level slot) already compiled on js and erlang at `main`, and `__tests__/browser/closure_beside_slot.dom.test.js` covers it. On rust it failed with another error: `internal: a constructor block's local isn't followed by its cell's store`. That error came with any file-level statement using a local function's reply, which `src/as_check.js` binds to a local first (`asraw1_a`). Rust took a constructor block's run of locals to end in a cell's store. It now ends in whatever statement reads the locals, emitted in the same scope as in a function body (`genRustBlockBind`, `blockBindRun` in `src/codegen/rust/statements.js`).
- **Tests:**
  - `__tests__/xml/over_slot_holes.test.js` (js, erlang, rust, browser: 8 pass):
    - a file-level `<node>{ over(xs) (x Integer) -> <node>{{ n }}</node> }</node>`: both elements hold `:@0:@0:@0`, which answers `3` and replays `4` on `bump.`;
    - `Scene.show!(bar())` at file level: the element is made, then sent.
  - On `main`, js fails with `'@0' names both a hole and a function`, and rust fails with that and the internal error.
  - `__tests__/front/addresses/fn_arms.front.test.js`: the three arms, each at its place.
  - Front: 6049 pass. js: 5138 pass.

### Probed (compile, main | branch)

| form | js | erlang | rust |
|---|---|---|---|
| the ticket's first, `{{ n }}` in the file's `over` lambda | names both → compiles | names both → compiles | names both → compiles |
| the ticket's second, `bar()` beside the file's slot | compiles → compiles | compiles → compiles | internal → compiles |
| `document.body().append!(bar())`, `bar = () -> <nav>x</nav>` | compiles → compiles | compiles → compiles | internal → compiles |
| `bar` called in a handler | compiles → compiles | compiles → compiles | compiles → compiles |
