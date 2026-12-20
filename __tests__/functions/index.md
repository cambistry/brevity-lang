# Functions

LLM orientation: this directory is the broad callable-behavior cluster. Use it for public handlers, private `#` functions, local lambdas, returns, params, silent functions, closures, recursion, higher-order calls, and subscriptions.

## Current Callable Forms

Public handler:

```brevity
@echo = (text: Text) -> :text
```

Private function:

```brevity
#secret = () -> result: 42
```

Local function/lambda:

```brevity
double = (n Integer) -> n * 2
```

Writing and silent functions:

```brevity
n *Integer = 0
@inc! = (i Integer) -> { n <- n + i }   \ writes; returns self
@reset. = { n <- 0 }                 \ silent; no reply
```

Open public handler:

```brevity
@add = (
  a: Integer
  b: Integer
) -->
sum Integer = a + b
:sum \ returns (sum: sum)
```

An open body starts on the line after `-->` and runs to the end of the file, or to `end` and the binding's name as written (`end @add`), on a line of its own. An `=` at the end of a line owes a value on the next line: `n Integer =` then `40 + 2`.

## Tested Behavior

- Public handlers form the actor's message surface.
- Private functions use `#name` and are callable only in their scope.
- Forward references to `#` functions compile.
- Bare helper functions are internal and excluded from service documents.
- Params support positional, named, key-mapped, mixed, and optional forms.
- Return forms include implicit tail expressions, `return value`, `return :name`, named replies, positional replies, and silent `name.` functions (`=> .` in docs).
- A function that writes is named `!` or `.`; no mark means read-only. A `!` function with no return type in its header has no tail return: falling off the end returns `self`, `return v` returns `v` ([`bang.test.js`](bang.test.js)); one with a type (`: T`) replies its tail ([`return_types.test.js`](return_types.test.js)).
- Docs and function types state the effect in the arrow: `->` reads, `=>` writes, `~>` claims to read. `=> self` and `=> .` are the self-returning and silent forms.
- `untracked` cells, functions and nested actors don't count as writes.
- Silent functions cannot be used as values; call them with a trailing `...`.
- Closures can capture state and can be addressable for subscription tests.
- `&name` passes a function reference to forms such as `over` and `reduce`. A writing function keeps its suffix (`&bump!`, `&fire.`), and a `->` slot rejects it.

## Effects in detail

Replying functions yield a value with `return`, or implicitly from a one-liner `->` arrow body (`@double = (n Integer) -> result: n * 2`). An effect-only (silent) function is named with a glued `.` and sends no reply; its type is `(…) => .`. A silent call ends in `...` (fire-and-forget), and the ellipsis stands for the dot, so a call never writes it (`fire...`, `Log.write(:message)...`):

```brevity
use Log = "/services/log"          \ its document: write. (message: Text) => .

@notify. = (message: Text) -> {
  Log.write(:message)...
}
```

A bare `return` exits a silent function early; `return value` is an error.

Parens are optional on any call with no args: `c.total`, `@total`, `bump!`, `c.inc!.total`, `c.inc!...`. A bare name of a function is therefore a call; the function itself is `&total`.

A function that writes is named with a glued `!`, which is part of its name: `c.inc!(5)` and `c.inc(5)` are different members. A `!` function has no tail return. Falling off the end returns `self`, and `return v` returns `v`:

```brevity
C = () -> *{
  acc *Integer = 0
  @inc! = (i Integer) -> { acc <- acc + i }     \ returns self
  @take! = {
    v Integer = acc
    acc <- 0
    return v
  }
  @total = () -> acc
}

@go = () -> C().inc!(5).inc!(2).total
```

A final value in a `!` function is an error, because it would be discarded. So is a value on one path and falling off the end on another: write `return self` on the second. `self` is a value anywhere, the actor's own address. On the wire a self-return is `{ re: '#<:>', ty: ':' }`: an address is a reply's one value, as any other is, and `#<:>` is the sender's own address in local form, `:` its class. Its parent promotes it, like any other local address, and adds its maker's address in `ty`: `{ re: '#<:Counter:1>', ty: ':Counter' }`. An actor no `new` built (the file, a singleton) tags its own `*`.

A signature's arrow states its effect, in service docs and function types. A name is never interpreted:

```
total () -> (Integer)        \ read-only
me () -> self                \ identity
guess () ~> (Integer)        \ purported read-only, not guaranteed
pop () => (Item)             \ writes, returns a value
sort (by) => self            \ writes, returns self
log (Text) => .              \ writes, silent
```

The compiler checks this. A function that writes must be named `!` or `.`, so a missing suffix is a guarantee. Local cells don't count, nor do writes to an actor created in the same function before it's passed on.

`untracked` before a declaration or doc entry says its writes don't count, for logs, metrics and caches. It applies to cells, functions and nested actors:

```brevity
untracked hits *Integer = 0

@get_value = {
  hits <- hits + 1     \ still read-only
  return value
}
```

## LLM Rules

- Use `#name` for private functions in new examples.
- Use `@name` only for externally callable handlers.
- Use `name: Type` for named params and `name Type` for positional params.
- Name silent/effect-only functions with a glued `.` (`fire.`) and call them with `...`.
- Do not assign the result of a silent function.
- Name a writing function `!`, end it with the write or a `return`, and bind a `!` call's value before chaining on it. Full rules: [Syntax Crib](../../docs/SYNTAX_CRIB.md).
- Prefer explicit return fields when generating examples for documentation.

## Documents

- [Function Returns](returns.md)
- [Silent Functions](silent.md)
- [Function Overloads](overload.md)
- [Function Subscriptions](subscribe.md)
