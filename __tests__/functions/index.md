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

Parens are optional on any call with no args: `c.total`, `@total`, `bump!`, `c.inc!.total`, `c.inc!...`. A bare name of a function is therefore a call; the function itself is `&total`. Only a function is called or taken by `&`: `count()` or `&count` on an Integer is a compile error (`'count' is an Integer, which isn't called`), as it is on a tuple or a term.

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

A final value in a `!` function is an error, because it would be discarded. So is a value on one path and falling off the end on another: write `return self` on the second. `self` is a value anywhere, the actor's own address. On the wire a self-return is `{ re: ':', ty: ':' }`: an address is a reply's one value, as any other is, and `:` in `re` is the sender's own address in local form, `:` in `ty` its class. Its parent promotes it, like any other local address, and adds its maker's address in `ty`: `{ re: ':Counter:1', ty: ':Counter' }`. An actor no `new` built (the file, a singleton) tags its own `*`.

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

The arrow in a function type is a promise about what fits there. A param, cell or name typed `(Integer) -> (Integer)` takes only a function that doesn't write; one that writes needs `=>`, and calling through it then makes the caller a writer ([`writing_function_slots.front.test.js`](../front/functions/writing_function_slots.front.test.js)):

```brevity
c *Integer = 0
apply! = (f (Integer) => (Integer)) : Integer -> f(1)
@go! = {
  x Integer = apply!((n Integer) -> {
    c <- n
    return n
  })
}
```

Typed `(Integer) -> (Integer)` instead, the same call is refused: `'apply' takes a read-only function here, but this one writes (c <- …). Its param type would need '=>'`.

`untracked` before a declaration or doc entry says its writes don't count, for logs, metrics and caches. It applies to cells, functions and nested actors:

```brevity
untracked hits *Integer = 0

@get_value = {
  hits <- hits + 1     \ still read-only
  return value
}
```

## Test Files

Also tested here, each file by its first `describe`:

- [`arguments.test.js`](arguments.test.js): arguments — runtime
- [`arrow_block_lambda.test.js`](arrow_block_lambda.test.js): arrow + block lambda — parses and shapes a braced Function body
- [`bind_value.test.js`](bind_value.test.js): a bind as a body's last line
- [`body_arrow.test.js`](body_arrow.test.js): no params: the braced body and the arrow give one AST
- [`body_cell_written_by_a_passed_function.test.js`](body_cell_written_by_a_passed_function.test.js): a body's cell written by a function it passes
- [`call_before_a_write_in_a_last_if.test.js`](call_before_a_write_in_a_last_if.test.js): a call to another actor before a write, in a body's last if
- [`class_fn_value_to_the_file.test.js`](class_fn_value_to_the_file.test.js): a class's function value given to the file's function
- [`closure_address.test.js`](closure_address.test.js): closure-as-address — primitive
- [`closure_captures.test.js`](closure_captures.test.js): a local function's captures
- [`closure_subscribe_interop.test.js`](closure_subscribe_interop.test.js): closure-subscribe — multi-ref capture
- [`closures_per_construction.test.js`](closures_per_construction.test.js): a closure kept after its site makes another
- [`conditional_return.test.js`](conditional_return.test.js): conditional return — block-body (lambda) functions
- [`conditional_return_in_while.test.js`](conditional_return_in_while.test.js): conditional return in while — runtime
- [`delimited_form.test.js`](delimited_form.test.js): delimited form — compilation
- [`forwarded_reply.test.js`](forwarded_reply.test.js): a reply that forwards one call
- [`function.test.js`](function.test.js): function — all forms
- [`function_from_list.test.js`](function_from_list.test.js): a call of a function taken from a List
- [`function_value_relayed_aside.test.js`](function_value_relayed_aside.test.js): a function value from further up, relayed to an actor not held
- [`function_value_rooted.test.js`](function_value_rooted.test.js): a function value passed into an instance
- [`function_value_to_an_instance_not_held.test.js`](function_value_to_an_instance_not_held.test.js): a class's function value given to an instance it doesn't hold
- [`functions_in_lists.test.js`](functions_in_lists.test.js): functions in a List
- [`higher_order.test.js`](higher_order.test.js): higher-order functions
- [`higher_order_cells.test.js`](higher_order_cells.test.js): a lambda in a cell of a higher-order function type
- [`implicit_return.test.js`](implicit_return.test.js): implicit return — single value
- [`inlined_bodies.test.js`](inlined_bodies.test.js): a body inlined at its call
- [`lambda_arg_own_call.test.js`](lambda_arg_own_call.test.js): a lambda given a call of its actor's function
- [`lambda_bound_value.test.js`](lambda_bound_value.test.js): a local lambda, bound
- [`lambda_captures_per_call.test.js`](lambda_captures_per_call.test.js): a lambda captures its own call's values
- [`lambda_in_tuple.test.js`](lambda_in_tuple.test.js): a lambda in a tuple, taken apart and called
- [`lambda_tail_call.test.js`](lambda_tail_call.test.js): a handler replying a call of its own lambda
- [`lambda_tail_own_call.test.js`](lambda_tail_own_call.test.js): a block lambda ending in a call of its actor's function
- [`lambda_value.test.js`](lambda_value.test.js): a lambda as a value
- [`lambda_writes_claim.test.js`](lambda_writes_claim.test.js): a lambda's writes claim, given to another actor
- [`lineal_form.test.js`](lineal_form.test.js): lineal function — runtime
- [`list_function_braced_return.test.js`](list_function_braced_return.test.js): a List function's braced function, a bind before its value
- [`list_function_of_a_named_lambda_in_a_branch.test.js`](list_function_of_a_named_lambda_in_a_branch.test.js): a named lambda given to a List function in a branch
- [`list_map_lambda_reads_locals.test.js`](list_map_lambda_reads_locals.test.js): a List.map lambda reading its function's locals
- [`local_function_argument_read_again.test.js`](local_function_argument_read_again.test.js): a name given to a local function, read again after
- [`local_function_param.test.js`](local_function_param.test.js): a function given to a local function's function param
- [`local_writing_fn_by_reference.test.js`](local_writing_fn_by_reference.test.js): a body's writing local function, passed by reference
- [`loop_and_inlined_lambda_bodies.test.js`](loop_and_inlined_lambda_bodies.test.js): a loop's body, an if's block and an inlined lambda's
- [`map_lambda_named_arg_call.test.js`](map_lambda_named_arg_call.test.js): a map's lambda ending in a local bound to a named-arg call
- [`member_function_ref.test.js`](member_function_ref.test.js): a service's function as a value
- [`named_return_values.test.js`](named_return_values.test.js): restructure
- [`names_the_runtime_uses.test.js`](names_the_runtime_uses.test.js): names a runtime uses for its own
- [`overload.test.js`](overload.test.js): overload — compilation
- [`overload_in_process.test.js`](overload_in_process.test.js): an in-process call to an overload
- [`overload_recursion.test.js`](overload_recursion.test.js): a recursive function with a clause added
- [`own_call_as_built_in_arg.test.js`](own_call_as_built_in_arg.test.js): an own call as a built-in method's arg
- [`own_call_as_send_arg.test.js`](own_call_as_send_arg.test.js): an own call as the arg of a call to another actor
- [`own_call_reply.test.js`](own_call_reply.test.js): a reply of an own function's call
- [`own_cells_per_call.test.js`](own_cells_per_call.test.js): a function's own cells
- [`param_capabilities.test.js`](param_capabilities.test.js): param capabilities — *Integer write-cap on lambda
- [`param_rename.test.js`](param_rename.test.js): named param — rename
- [`private.test.js`](private.test.js): private functions — compilation
- [`profile.test.js`](profile.test.js): reply forms
- [`public.test.js`](public.test.js): public function
- [`public_params.test.js`](public_params.test.js): public params — runtime
- [`public_return.test.js`](public_return.test.js): public function return — same-line + delimited
- [`readonly_param.test.js`](readonly_param.test.js): readonly param — &Type permits reads
- [`recursion.test.js`](recursion.test.js): recursion
- [`reply_untyped_names.test.js`](reply_untyped_names.test.js): a reply of an untyped local, by name
- [`request_from.test.js`](request_from.test.js): a function reads its request's fr
- [`return.test.js`](return.test.js): function return — all forms
- [`return_object.test.js`](return_object.test.js): returning a tuple forwards a reply
- [`return_shapes.test.js`](return_shapes.test.js): generated docs
- [`silent.test.js`](silent.test.js): silent functions — runtime
- [`silent_dot.test.js`](silent_dot.test.js): silent name — definition
- [`single_expression.test.js`](single_expression.test.js): single-expression functions — runtime
- [`slot_lambda_params.test.js`](slot_lambda_params.test.js): slot lambdas — run with the types their slot gives
- [`subscribe.test.js`](subscribe.test.js): subscribe — runtime
- [`tail_after_if.test.js`](tail_after_if.test.js): a call as a body's last line, after an if statement
- [`untyped_param_arithmetic.test.js`](untyped_param_arithmetic.test.js): arithmetic on Anything operands
- [`unused_values.test.js`](unused_values.test.js): a value something uses
- [`void_return.test.js`](void_return.test.js): void return — runtime
- [`warnings.test.js`](warnings.test.js): compiler warnings
- [`zero_arity.test.js`](zero_arity.test.js): zero-arity calls without parens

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
