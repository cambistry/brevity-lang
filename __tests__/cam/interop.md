# Remote Interop

LLM orientation: use this as the current guide for ordinary cross-actor calls. The core point is that the source can read like a function call while still lowering to explicit Plover message traffic.

## Canonical Dependency Form

```brevity
use Remote = "Remote"              \ its document: get (url: Text) -> (response: Text)

@call_remote = (
  url: Text
) -->
  :response Text = Remote.get(:url)
  return :response
end @call_remote
```

Expected behavior:

- incoming `call_remote` receives `{ url }`
- actor emits outgoing `get` to `Remote`
- host or remote actor replies with `re: { response: ... }`
- original caller receives the handler reply

## Silent Calls

Call a silent remote operation with a trailing `...` from a replying handler. Calling a silent operation counts as a write, so the handler is named with `!`:

```brevity
use Store = "Store"                \ its document: notify. (msg: Text) => .

@send_notify! = (
  msg: Text
) -->
  Store.notify(:msg)...
  return ack: "ok"
end @send_notify!
```

The outgoing `notify.` message is still sent to `Store`, but the handler does not wait for a value from `notify`.

## Tested Patterns

- Two-actor request/reply.
- Silent remote public functions.
- Three-actor chains where each actor transforms and forwards a result.
- Callback flow where a worker calls back into the original boss actor.
- External sends in [`external_send.test.js`](external_send.test.js) using both fire-only and receive forms.

## LLM Rules

- Use `name: Type` for named parameters in current examples.
- Use `return :name` or `return field: expr` for replies.
- Include `ty` when describing raw wire input/output expectations.
- Treat `Remote.get(...)` as syntax for a typed actor message, not a local method call.
