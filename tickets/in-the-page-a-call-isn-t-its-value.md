---
created: 2026-12-29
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
