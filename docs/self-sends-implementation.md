# Self-Sends: Implementation Notes

## Overview

Private function calls in Brevity are now **self-sends** — they route through the actor's message dispatch rather than being direct method calls. This means every function defined in an actor body is a handler on `self`, addressable by name through the same dispatch path as public `@` functions.

A call like `double(5)` inside a handler body compiles to a message `{op: [[5], "~double"], ty: "Integer", fr: "__self"}` sent to `self` (a non-public function's wire label is `~double`; a public `@double` travels bare as `double`, see `src/codegen/wire_labels.js`). The dispatch finds the `~double` handler, executes it, and returns the result to the caller.

## Motivation

1. **Forward references**: Functions defined later in the actor body can be referenced by functions defined earlier, because the reference is a name (message target), not a captured value.

2. **Uniform dispatch**: Public and private functions use the same dispatch path. No semantic difference — only visibility (`@` marks the public API). A non-public handler answers only in-process senders (`__self`, `__parent`, `__inner`, `__test`); from outside it is unhandled.

3. **Testability**: Internal functions can be exercised by sending them messages from a test (`fr: "__test"`), without needing public wrapper functions.

4. **Future: actors all the way down**: Sub-processes hosted by an actor are messageable through the parent with the same affordances. Self-sends are the first step.

## Wire Format

Self-sends never leave the actor, so they are dispatched in the runtime's in-process (held) form of an op: the op name last, preceded by its arg list, which is always an array. (The wire's call object, `{ "name": args }`, is made from this form only as a message leaves: `_bv_op_out` in `src/codegen/javascript/runtime/wire.js`.) The JS and Rust targets also send the args' tags (`ty`, reduced as on the wire), as made:

```
// No args
{ id, op: "~functionName", fr: "__self" }

// One positional arg
{ id, op: [[arg1], "~functionName"], ty: "Integer", fr: "__self" }

// Positional args
{ id, op: [[arg1, arg2], "~functionName"], ty: ["Integer", "Text"], fr: "__self" }

// Named-only args
{ id, op: [[{ key: value }], "~functionName"], fr: "__self" }

// Mixed positional + named
{ id, op: [[pos1, pos2, { key: value }], "~functionName"], fr: "__self" }
```

The `fr: "__self"` marker tells dispatch to:
- Accept a message without `ty` (JS tags an untagged in-process message by its args' values)
- Skip type matching guards on a non-overloaded handler (an overloaded one is still picked by the message's tags when it has them, else by its values)
- Let it reach non-public handlers
- Route the reply back internally rather than to the external binding

## JavaScript Implementation

### Architecture

JS actors are classes with `#dispatch(message)` as the central routing method. Self-sends add a `#selfSend(op, scope, named = false, tags = undefined, ans = null)` method (`src/codegen/javascript/classes.js`) that:

1. Resolves a function value given as its address (`#<:g:@0>`) to the arm that answers it, and tags the args (`ty`) from `tags`, or from the args' values
2. Creates a pending promise keyed by a local ID (`_bvLocalId()`); a call of a silent function (`f.`) creates none and doesn't wait
3. Calls `#dispatch` directly (awaited) with `fr: "__self"` and the calling scope (`_scope`, which a callee's `(:fr)` reads)
4. Dispatch executes the handler, builds the reply, and routes it back through `_receive()`
5. `_receive()` resolves (or, for an `ex`, rejects) the pending promise with the reply
6. The caller wraps the result in `BvObject.pack()` to get a tuple, or reads a reply known to be one value directly

```javascript
async #selfSend(op, scope, named = false, tags = undefined, ans = null) {
    // ... op's function value resolved, args tagged: ({ op, ty } = _bv_call_op(op, ty))
    const id = _bvLocalId();
    const p = new Promise((resolve, reject) => this.#pending.set(id, { resolve, reject }));
    await this.#dispatch({ id, op, ...(ty !== undefined && { ty }), fr: '__self', ...(scope !== undefined && { _scope: scope }), ...(ans !== null && { _ans: ans }) });
    return p;
}
```

### Dispatch Routing

The reply routing in `#dispatch` checks `fr`:

```javascript
const _route = message._route || (from === '__self'
    ? (msg) => this._receive(msg)    // back to self — resolves pending promise
    : (msg) => this.#binding.post(msg));  // external — goes to stdout/parent
```

This applies to success replies, error replies, and unhandled replies.

### Call Site Generation

A private function call `double(5)` generates:

```javascript
// Old (direct call):
await this.#doubleFn(BvObject.pack([5]))

// New (self-send):
BvObject.pack(await this.#selfSend([[5], "~double"], scope, false, tags))
```

The `BvObject.pack()` wrapper converts the `re` value back into a tuple for the caller to destructure. A call whose reply is known to be one positional value skips it and reads `(await this.#selfSend(...))[0]`.

### FnRef (`&name`)

Function references to actor functions generate a closure that self-sends:

```javascript
// &double becomes (wrapped in _bvFn with its address and signature):
(async (_s) => BvObject.pack(
    await this.#selfSend([BvObject.args(_s), "~double"], undefined, Object.keys(_s.named).length > 0)
))
```

This puts the tuple's positional/named values back into an arg list for the self-send.

### Private Functions in Dispatch

Private functions are added to the same `if/else if` dispatch chain as public functions:

```javascript
if (opName === "test") { ... }
else if (opName === "~double" && (from === '__parent' || from === '__inner' || from === '__self' || from === '__test' || _matchTypes(...)) && (from === '__parent' || from === '__inner' || from === '__self' || from === '__test')) { ... }
```

The `from === '__self'` check bypasses type matching — the caller already knows the types — and the second check keeps a non-public function from answering a sender outside the process. (An overloaded function is matched by the message's tags when it has them, whoever sent it, and by its values otherwise.)

### Key Challenge: Async Timing

The initial implementation used `this.receive({ id, op, fr: '__self' })` inside the promise constructor. But `_receive()` calls `#dispatch()` without `await`, so dispatch hadn't completed when the promise caller continued. The fix: call `#dispatch` directly with `await`:

```javascript
const p = new Promise((resolve, reject) => this.#pending.set(id, { resolve, reject }));
await this.#dispatch({ id, op, ...(ty !== undefined && { ty }), fr: '__self', ... });  // must await
return p;
```

### Lambdas as Dispatch Handlers (JS)

JS now matches the Rust pattern: lambda assignments become string labels dispatched through `#selfSend`, with captures stored in private class fields.

```javascript
// factory = (n Integer) -> { inner = { n as Integer }; &inner }
// becomes:

// At definition site:
this.#_cap__lambda_0_n = n;
const factory = "~_lambda_0";

// In dispatch:
} else if (opName === "~_lambda_0") {
    const n = this.#_cap__lambda_0_n;
    // ... body using captured n
}
```

Function-typed parameter calls use runtime dispatch since the value may be either a string label or a closure (from outer-ref lambdas):

```javascript
typeof f === 'string'
    ? BvObject.pack(await this.#selfSend([[args], f], scope, named, tags))
    : await (f)(payload)
```

Lambdas that read/write outer refs (`RefRead`, `SetStatement` on non-state refs, child actor sets) remain as closures — they need live ref cell access.

### Key Challenge: Closure Capture

For the remaining closure-form lambdas (outer-ref access), the JS codegen wraps them in IIFEs to capture free variables. State variables (`_stateVarNames`) must be excluded from capture — they're accessed via `this.#name`, not as closures. Similarly, actor function names (`_actorFnNames`) are excluded since they're now self-sends, not local variables.

---

## Erlang Implementation

### Architecture

Erlang actors are single-process modules where `handle_op/5` is the dispatch function. Self-sends add a `self_send/2` helper that calls `handle_op` directly and wraps the result (a function value given as its address, `#<:g:@0>`, is first resolved to the arm that answers it; `self_send_re/2` is the same but returns the reply's values as they come):

```erlang
self_send(OpName, Payload) ->
    {Msg_, Arg_} = bv_arg_in_(Payload, #{}),
    {ok, Re, Ty} = bv_call_as_(fun() -> bv_call_self_(fun() -> handle_op(OpName, Msg_, Arg_, <<"0">>, <<"__self">>) end) end),
    bv_tuple_vals_(bv_unwire_reply(Re, Ty), Ty).
```

This is simpler than JS because Erlang is synchronous within a process — no promises needed.

### Call Site Generation

A private function call `double(5)` generates:

```erlang
%% Old (direct call):
double_fn({[5], #{}})

%% New (self-send):
self_send(<<"~double">>, bv_arg_(5))
```

The result is already a tuple `{Positional, Named}` because `self_send` splits the reply by its tags (`bv_tuple_vals_`).

### FnRef (`&name`)

Function references generate lambdas that self-send:

```erlang
%% &double for over/reduce:
fun(Item_) -> bv_object_one(self_send(<<"~double">>, bv_arg_(Item_))) end
```

### Private Functions in Dispatch

Private functions are added to `genDispatch` alongside public functions. The same `handle_op` clause chain handles both:

```erlang
handle_op(<<"test">>, Message, Payload, _Id, _From) -> ...;
handle_op(<<"~double">>, _Message, _Payload, _Id, From) when From =/= <<"__self">>, From =/= <<"__test">>, From =/= <<"__parent">>, From =/= <<"__bv_internal">> ->
    {error, <<"~double">>};
handle_op(<<"~double">>, Message, Payload, _Id, _From) -> ...;
handle_op(Op, _Message, _Payload, _Id, _From) -> {error, bv_ex_key_(Op)}.
```

A non-public function's first clause refuses a sender from outside the process.

### Type Matching Bypass

Erlang type matching checks `ty` in the handler's type-check expression, which `From` short-circuits:

```erlang
(From =:= <<"__self">> orelse From =:= <<"__test">> orelse match_types_positional(Message, ...))
```

The `From =:= <<"__self">>` short-circuits the type check. An overloaded handler is instead picked by the message's tags when it has them (`bv_tagged_(Message)`), whoever sent it, and by its values when it hasn't.

### Key Challenge: Function Definition Order

Erlang requires functions to be defined before they're referenced (or forward-declared). The `self_send` helper calls `handle_op`, so it must be emitted AFTER `handle_op` in the generated module. The codegen places `self_send` after the `handle_op` clauses.

### Key Challenge: Named-Only Payloads

`greet(name: "world")` has no positional args, only a named arg. The in-process payload must still say which it is: a map alone, not a list containing a map. This is not the form of a held `op`, where an arg list is always a list (`[[#{...}], <<"~greet">>]`), nor of the wire, where it is the call object `{ "~greet": { "name": "world" } }`. The codegen (`erlCallArg`, `src/codegen/erlang/expressions.js`) marks each case:

```javascript
if (pos.length === 0 && named.length === 0) return '#{}';
if (pos.length === 1 && named.length === 0) return `bv_arg_(${pos[0]})`;
if (pos.length === 0) return `bv_named_arg_(#{${named.join(', ')}})`;  // named-only
return `bv_args_([${pos.join(', ')}], #{${named.join(', ')}})`;      // mixed
```

### Key Challenge: SSA and Reply Fields

Erlang variables are single-assignment (SSA). When a variable is rebound (`x = 1; x = 2; x = 3`), the codegen generates `X`, `X__1`, `X__2`. Reply fields like `-> :x` must resolve to the latest SSA binding. The `resolveSSAName` function handles this, with `stmtIdx` set to `body.length` for the reply statement to ensure it sees all bindings.

---

## Rust Implementation

### Architecture

Rust actors are structs with a `dispatch` method. Self-sends extract the match logic into a `handle_op` method that returns the result directly:

```rust
fn handle_op(&mut self, op_name: &str, message: &Value, payload: &Value, from: &str, id: &str)
    -> (Option<Value>, Option<Value>, bool)
{
    let _s = BvObject::pack(payload);
    let mut re: Option<Value> = None;
    let mut bva_re: Option<Value> = None;
    let mut handled = false;
    match op_name {
        "test" => { ... }
        "~double" if from == "__self" || from == "__test" || match_types_positional(...) => { ... }
        _ => {}
    }
    (re, bva_re, handled)
}

fn self_send(&mut self, op_name: &str, payload: &Value) -> Value { self.self_send_msg(op_name, &json!({}), &bv_call_in(payload.clone())) }
fn self_send_msg(&mut self, op_name: &str, msg: &Value, payload: &Value) -> Value {
    // ... a function value's address (#<:g:@0>) resolved to its arm
    let (re, ty, _handled) = self.handle_op(op_name, msg, payload, "__self", "");
    let re = match (re, ty.as_ref()) { (Some(r), Some(t)) => bv_unwire_reply(&r, t), (r, _) => r.unwrap_or(Value::Null) };
    self.last_self_ty = ty;
    re
}
```

The `dispatch` method calls `handle_op` and routes the result to the binding. `self_send` tags the args (`bv_call_in`), calls `handle_op` directly and returns the `re` value, keeping its tags in `last_self_ty`.

### Call Site Generation

A private function call `double(5)` generates:

```rust
// Old (direct call):
self.double_fn(&BvObject { positional: vec![json!(5)], named: Map::new() })

// New (self-send):
{
    let mut _tys: Vec<Value> = Vec::new(); let mut _arr: Vec<Value> = vec![json!(5)];
    let _payload = bv_call_tagged(Value::Array(_arr), Value::Array(_tys));
    let _re = bv_call_self(|| self.self_send("~double", &bv_call_in((_payload).clone())));
    BvObject::tagged(&_re, self.last_self_ty.take())
}
```

The block expression builds the payload with its tags, self-sends, and wraps the result with the reply's tags.

### Key Challenge: `json!` Macro Limitations

The `serde_json::json!` macro cannot handle complex Rust expressions inside array literals. Mixed positional+named payloads like `json!([5, { let mut m = Map::new(); ... }])` fail with "unexpected end of macro invocation."

The fix: build the payload using `Vec` and `Value::Array` instead of `json!`:

```rust
{
    let mut _arr: Vec<Value> = vec![json!(10)];
    {
        let mut m = Map::new();
        m.insert("label".to_string(), json!("hi"));
        _arr.push(Value::Object(m));
    }
    let _payload = Value::Array(_arr);
    let _re = self.self_send("~mix", &_payload);
    BvObject::pack(&_re)
}
```

### Key Challenge: `BvObject` Preamble

The `BvObject` type was previously only included when the actor needed it (had params or private functions). With `handle_op` always calling `BvObject::pack`, the preamble is now unconditionally included.

### Key Challenge: Match Types Functions

The `match_types` and `match_types_positional` functions were only emitted when public functions had typed params. With private functions now in the dispatch chain, these functions must also be emitted when private functions have typed params:

```javascript
const allDispatchFns = [...publicFns, ...privateFns];
const needsMatchTypesPos = allDispatchFns.some(h =>
    h.params.some(p => p.type && !p.rest && p.positional)
);
```

### Lambdas as Dispatch Handlers

When a lambda is passed as an argument to a function with a function-typed parameter (e.g., trailing blocks), the lambda is registered as a temporary dispatch handler with a generated name like `_lambda_0`. The call site passes the handler name as a string in the payload. The receiving function calls `self.bv_call_fn(&f, &payload)` which extracts the handler name and self-sends to it.

```rust
// bv_call_fn: dispatch to a handler name stored in a Value
fn bv_call_fn(&mut self, fn_val: &Value, payload: &Value) -> Value {
    let fn_name = fn_val.as_str().unwrap_or("");
    self.self_send(fn_name, payload)
}
```

At the call site, `double(5) (x) -> { x * 2 }` generates:

```rust
// The lambda becomes a dispatch handler:
"_lambda_0" => {
    let x: i64 = _s.positional.get(0)...;
    re = Some(json!([json!(x * 2)]));
    handled = true;
}

// The call site passes the handler name as a string:
let _payload = Value::Array(vec![json!(5), Value::String("_lambda_0".to_string())]);
let _re = self.self_send("~double", &_payload);
```

`&fnRef` references to actor functions work the same way — `&double` names the `~double` dispatch handler.

### Key Challenge: Avoiding `json!` Macro

Self-send payloads must be built with native `Value` construction (`Value::Array(vec![...])`, `Value::Object(map)`) rather than the `json!()` macro. The `json!` macro uses pattern matching internally and cannot handle complex Rust expressions like method calls or block expressions inside array literals.

### Key Challenge: Nested `&mut self` Borrows

Nested function-typed param calls like `f(g(1))` require two `self.bv_call_fn` calls. Rust's borrow checker rejects nested `&mut self` borrows in the same expression. The fix: pre-compute inner calls to temporary variables:

```rust
// f(g(1)) generates:
let _fnarg_0 = self.bv_call_fn(&g, &Value::Array(vec![json!(1)]));
self.bv_call_fn(&f, &Value::Array(vec![_fnarg_0]))
```

### Key Challenge: Rust Reserved Keywords

Brevity variable names like `fn` are valid identifiers but are reserved keywords in Rust. All variable declarations and references go through `rustIdent()` which prefixes reserved words with `r#` (e.g., `r#fn`).

### Lambdas as Dispatch Handlers (Returned Functions)

Lambdas that escape their defining scope (returned as values via `->`) are registered as dispatch handlers with state-stored captures. Only escaping lambdas use this path — locally-called lambdas are inlined at call sites by the function pipeline.

```rust
// factory = (n Integer) -> { inner = { n as Integer }; &inner }
// becomes handler "_lambda_0" with capture of `n` stored in self.state

// At definition site:
self.state.insert("_cap__lambda_0_n".to_string(), json!(n));
let factory = Value::String("_lambda_0".to_string());

// In dispatch:
"_lambda_0" => {
    let n = self.state.get("_cap__lambda_0_n").cloned()...;
    // ... body using captured n
}
```

The `isReturned` guard ensures only escaping lambdas get this treatment:

```javascript
const isReturned = body.some(bs => bs.type === 'Reply' && bs.fields.some(f =>
    (f.name === s.name) () (f.expr?.type === 'Identifier' && f.expr.name === s.name)
));
```

Free variable detection excludes both params and body-local assignments:

```javascript
const localScope = new Set([...paramNames, ...bodyLocals]);
```

### Nested Lambda Inlining

When a lambda body is inlined at a call site, nested function definitions inside that body are tracked and inlined at their own call sites. This handles grandparent-scope capture without real Rust closures:

```
\ Source:
x Integer = 7
outer = (a) -> {
    inner = { x + a }        \ captures x (grandparent) and a (parent)
    r Integer = inner()
}
result Integer = outer(3)  \ → 10
```

The inlining code tracks `innerFnDefs` within each inlined body. When `outer(3)` is inlined, the body statement `inner = { x + a }` is recognized as a nested function definition and skipped. When `r = inner()` is encountered, `inner` is found in `innerFnDefs` and its body `x + a` is inlined — with both `x` and `a` in scope from the enclosing inlined context.

---

## Cross-Target Consistency

All three targets implement the same semantics:

1. **Private functions are dispatch handlers** — added to the same match/if chain as public functions
2. **Self-sends bypass type matching** (except an overloaded function's, picked by tags or values) — `from === "__self"` / `From =:= <<"__self">>` / `from == "__self"`
3. **Self-sends bypass schema validation** — no `ty` required
4. **Reply routing is internal** — self-send replies go back to the caller, not to the external binding
5. **Op format is the held one** — `[[args], "opName"]` (or `"opName"` alone with no args), as any message is held inside an actor; only a message leaving the actor takes the wire's call-object form
6. **Non-public functions answer only in-process senders** — `__self`, `__parent`, `__test` (and `__inner` in JS)

The only difference is mechanism:
- **JS**: Promise-based async (dispatch is async, reply resolves pending promise)
- **Erlang**: Synchronous direct call (same process, `handle_op` returns directly)
- **Rust**: Synchronous direct call (`handle_op` returns tuple, `self_send` extracts `re`)
