---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/in-the-page-a-call-isn-t-its-value
---
# Fix: in the page, a call isn't its value

Problem: each of these, in a page's script.

```brevity
use document
use HTTP
use :eval = JS
use :p, :div = HTML
body = document.body()

g = (k Text) -> {
  if (k == "z") { return "none" }
  return k
}
body.append!(<p>#{g("a")}</p>)               \ shows [object Object]; expect a

one = (x Text) -> eval("'p:' + '#{x}'")
a Text = one("q")                            \ "the destructure got 0 values for 1", at boot

body.append!(div(id: "a"))                   \ boot fails: {append!: op_one_bracketed}

url = (k Text) -> "/#{k}"
got *List[Text] = []
keep! = (k Text, t Text) -> { got <- List.append(got, "#{k}=#{t}") }
run! = () -> {
  ks *List[Text] = ["a", "b"]
  repeat while not List.empty?(ks) {
    k Text = List.first(ks) as Text
    ks <- List.slice(ks, 1)
    keep!(k, HTTP.get(url(k)))               \ "k is not defined": url(k) is bound ahead of the loop
  }
}
```

## Expect

1. **A call in markup's `#{…}` shows its one value,** guarded or plain, as in a Text's.
2. **A grant's reply is forwarded by a function whose whole value it is.** Its type is right (`Text`, with
   or without `: Text` written); the js holds the reply whole without awaiting it, where the typed form's
   awaits:

   ```js
   BvObject.whole(this.#_read(_bv_ans, …, "JS", …))         // (x Text) -> eval(…)
   BvObject.pack(await this.#_read(_bv_ans, …, "JS", …))    // (x Text) : Text -> eval(…)
   ```
3. **An element built in `append!`'s arg is appended as a bound one is** (`d = div(id: "a")`, then
   `body.append!(d)`).
4. **A call's arg is evaluated where the call is written.** Only a local call under a service call's arg is
   hoisted: `HTTP.get("/#{k}")` and `keep!(k, twice(url(k)))` stay in the loop. Check the same shape on
   erlang and rust with a service they have.

Tests: a dom test of each, 3's beside `__tests__/html/attributes.dom.test.js`. After it,
`site/board/board.bv` may bind no URL ahead.

## Merged from

- `a-call-in-markup-s-interpolation-shows-its-reply-s-object`
- `a-function-whose-value-is-a-js-grant-call-replies-nothing`
- `an-element-constructed-in-an-append-s-arg-fails-the-page-s-boot`
- `a-service-call-s-local-arg-in-a-loop-is-evaluated-before-the-loop`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-call-used-as-a-value-is-its-one-value`, this child's commit, above
`a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch`'s.

1. **Markup's `#{…}`:** a call there is under its `as`, as a built-in's arg is (src/as_check.js, a
   `DomConstructor`'s `strinterp` children), guarded or plain.
2. **A grant's reply forwarded:** a call to another program bound whole, a destructured member's
   included (`eval(…)`, its `to` that program's address), is a send waited on (js `BvObject.whole(BvObject.pack(await …))`,
   src/codegen/javascript/statements.js). `one` and `two`, typed or not, reply `Text`.
3. **An element built in `append!`'s arg:** a construction sent (`op` `$new`) given to a member call is
   the actor it made (src/codegen/javascript/expressions.js `argWireVal`). A class of the file's was
   right already, on every target.
4. **A call's arg where the call is written:** `hoistOwnCallArgs` binds just ahead of its own statement,
   never into a block's statements, which are lowered as their own list (src/as_check.js). On `main` it
   bound ahead of the loop on every target. `site/board/board.bv` binds no URL ahead.

Tests: `__tests__/browser/a_call_in_the_page.dom.test.js` (1, 2, 4), the append in
`__tests__/html/attributes.dom.test.js` (3), `__tests__/functions/call_args_where_written.test.js` (4's shape,
every target), its place in `__tests__/front/functions/call_as_one_value.front.test.js`.

### Probed

Run; `main` 45ea535e2.

| Shape | main | branch |
|---|---|---|
| page: `<p>#{g("a")}</p>`, `g` guarded; `<p>#{h("b")}</p>`, plain | `[object Object]`, both | `a`, `b` |
| page: `a Text = one("q")`, `one = (x Text) -> eval(…)`; `two` typed `: Text` | boot fails, "destructure got 0 values for 1" | `p:q`, `t:r` |
| page: `@one = () -> one("r")`, `@two` | (boot fails) | `p:r` / `t:s`, ty `Text` |
| page: `body.append!(div(id: "a"))`; bound first | boot fails | both appended |
| js, erlang, rust: `k.take(P(4))`, a class of the file's constructed in the arg; bound | 4, 5 | 4, 5 |
| page: `keep!(k, HTTP.get(url(k)))`, `keep!(k, twice(url(k)))` in a loop | boot fails, `k is not defined` | `a=A, a=/a/a, b=B, b=/b/b` |
| js, erlang, rust: `out <- List.append(out, k.echo(url(i)))` in a loop | `/0`, `/0` | `/1`, `/2` |
| js, erlang, rust: the same in an `if`'s block after a bind | — | `/2` |
| the board page (`board_page.dom.test.js`), its URL unbound | — | passes |

Not probed: markup's `#{…}` of a call on an instance (the `as` is the built-in arg's, probed in the
other child); erlang and rust of 1–3, which have no page.
