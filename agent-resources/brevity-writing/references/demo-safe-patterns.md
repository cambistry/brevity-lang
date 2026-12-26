# Demo-Safe Patterns

These patterns are intentionally small and repetitive. Copy them rather than trying to compress them.

## 1. Simple Public Status Handler

```brevity
@status = () -> ok: "ready"
```

Use this for health, readiness, and obvious demo-visible state.

## 2. Service Call and Return

```brevity
use DB = "services/db"             \ its document: lookup (key: Text) -> (value: Text)

@fetch = (
  key: Text
) -->
  :value Text = DB.lookup(:key)
  return :value
end @fetch
```

Use this when the actor delegates to a declared dependency and returns the result.

## 3. Service Call, Transform, Return

```brevity
use Math = "services/math"         \ its document: double (n: Integer) -> (result: Integer)

@compute = (
  n: Integer
) -->
  :result Integer = Math.double(:n)
  return answer: result + 1
end @compute
```

Use this when you want to show application logic layered over a dependency call.

## 4. Remote Instance at File Init

```brevity
use WebView = "WebView"            \ its document: (path: Text) -> *{ open., getTitle, close. }

view = *WebView(path: "/my_view")

@open. = { view.open... }

@workflow! = {
  view.open...
  :title Text = view.getTitle()
  view.close...
  return :title
}
```

`@workflow!` calls silent functions, which write, so it takes `!`.

Use this when the actor owns a long-lived remote surface such as a WebView.

## 5. Factory With Mutable Content

```brevity
use HTML::div                      \ the host supplies HTML's document

content *Text = "initial"

@bump. = (v: Text) -> { content <- v }
@create = () -> <div>{{ content }}</div>
```

Use this when you need a small reactive demo surface.

## 6. Echo / Round-Trip Handler

```brevity
@echo = (text: Text) -> :text
```

Use this for smoke tests and wiring checks.

## 7. Prefer Explicit Multi-Step Flow

```brevity
use DB = "services/db"             \ its document: put! (key: Text, value: Text) => self

@saveAndReport! = (
  key: Text
  value: Text
) -->
  DB.put!(:key, :value)
  return ok: "saved"
end @saveAndReport!
```

Use obvious sequencing. Avoid packing too much into one expression. `DB.put!` writes, so the handler is named `!`, and it ends with `return` because a `!` function has no tail return.

## 8. Counter With Read, Write and Silent Handlers

```brevity
count *Integer = 0

@total = () -> count
@inc! = (by: Integer) -> { count <- count + by }
@reset. = { count <- 0 }
```

No mark reads, `!` writes and returns self, `.` writes without replying. Callers fire `.` handlers with `...`.
