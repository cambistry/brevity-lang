# Map, and how a collection literal is typed (2026-12-26)

The user, 2026-12-24 to 2026-12-26, a design conversation begun from the block on
`a-tuple-is-refused-as-a-slot-s-value` (the HTML document's `data:` holds a tuple in a slot).

Supersedes:
- `vocabulary-refactor-2026-05-15.md` §6, where it says how a key is matched: by a canonical
  encoding, not a BLAKE3 hash (below). Map as a built-in, distinct from a term, stands.
- `every-name-is-typed-2026-12-08.md`, rule 2, for a collection literal: an empty or mixed one at
  rest takes no type from its value (below).
- `functions/silent.md`'s `{}` bodies (`@notify. = (msg: Text) -> {}`, `fire. = {}`).

## Braces

- **Braces group statements and open a scope.** Empty braces where a body stands are an empty
  body (notes/a-silent-tail-2026-12-28.md, 7, superseding "an empty body is never braces"):
  - an empty reply is `() -> ()`, and `() -> {}` means the same;
  - an empty silent body is `-> ...` (`(msg: Text) -> ...`, `fire. = () -> ...`), or `{}` under a
    silent name (`fire. = {}`). `...` marks a silent call already (`fire...`).
  - A silent function's `-> ()` is refused: `()` is an empty reply, and a silent function gives
    none (no `re`, against `re: []`).
  - `@go! = () -> ()` is refused because it writes nothing (`'@go!' never writes`), not as a
    discarded value.
- **`{}` as a value with no type is refused,** as an untyped `[]` is (below). A declared reply
  (`() : Map[K, V] -> {}`) or `as` types braces where a body stands as the empty Map.
- **An empty block, as a placeholder,** compiles with a warning (`An empty block '{}' does
  nothing`) where braces are a block of statements whose value nothing uses: an `if`'s branch, a
  `repeat`'s block, a `catch`'s and a label's (`#a {}`). `if (cond) {} else { … }`. A block is a
  statement, never a value: `x = if (cond) {}` is refused. A function's body is no block (an
  `over`'s or a `sub`'s trailing block included): its empty braces are an empty body.
- **Braces that hold members are no body:** `*{}`, `actor {}`, `^ { }`, `as { }` stay.
- **A silent body needs no trailing `...`.** Its name's `.` says it is silent, and every
  statement in it is already refused as a value (`'n + 1' is a value, and nothing uses it`).

## The literal

- **`{ k => v, … }` is a Map.** `=>` after the first expression in braces is what makes it one:
  no body has `=>` there. A key is any expression: `{ "user-id" => id }`, `{ k => v }` keyed by
  what `k` holds.
- **`{}` is the empty Map wherever a value stands,** braces with nothing but whitespace and
  comments in them included; where a body stands, an empty body (Braces, above). `Map()` is the empty Map too, as `List()` is the empty List.
- **`{ a: 1 }` is no Map:** `a: 1` is a named slot, and `{ a: 123 }` is already a function
  replying it.
- A duplicate key in a literal: a compile error when both are constants; otherwise the last wins.
- Spread in a literal (`{ ...m, "a" => 1 }`): later.

## The type

- **`Map[K, V]`, always two params.** No `Map[T]` for now: it reads as a set of T.
- **Built in, as List is,** not by the library mechanism.

## How a collection literal is typed

As Swift types one. Infer where the literal shows the type; a declaration where it would
otherwise be improvised:

```brevity
list = [1, 2, 3]                   \ List[Integer]
list = [1, null]                   \ List[Integer?]: null composes into '?'
list = []                          \ refused: an empty List needs its type
list = [1, "a"]                    \ refused: mixed elements need a declared type
list List[Integer | Text] = [1, "a"]
list List[Anything?] = [1, "a"]
m = { "a" => 1 }                   \ Map[Text, Integer]
m = {}                             \ refused: an empty Map needs its type
m Map[Text, Anything?] = {}
```

- **In transit, a value's type may be composed; at rest, a name with no written type refuses one
  composed.** A declared slot checks what arrives:

  ```brevity
  list List[Integer | Text] = [1, 2, 3] |> List.append("a") |> List.append("b")
  \ [1, 2, 3] is List[Integer]; each append composes List[Integer | Text] in transit;
  \ the slot's type checks it
  ys = List.append(ints, "a")        \ refused at the bind: a composed type needs declaring
  ```

  A declared `List[Integer]` is a statement of intent: appending a Text is more often a mistake,
  and the fix is to declare the receiver.
- **A reply with no declared type is at rest, as a bind is:** `f = () -> List.append([1], "a")`
  needs `: List[Integer | Text]`. A lambda given as an arg is at rest too, its reply flowing on
  to the call or not: `List.map(xs, (x) -> [x, "a"])` is refused, and `(x) : List[Integer |
  Text] -> [x, "a"]` passes (the user, 2026-12-26).
- **Numbers of different types are mixed elements:** `[1, 2.5]` is a composed `List[Integer |
  Decimal]`, refused unwritten (the user, 2026-12-26). Whether Integer literals widen into a
  written `List[Decimal]` is open.
- **A union written anywhere passes:** `r = g()`, where `g` declares `List[Integer | Text]`, is
  typed by it. Only a union the compiler composed is refused at rest.
- **An empty literal is typed by its slot, param, declared reply or `as`** (`{} as Map[Text,
  Text]`), and refused elsewhere.
- **A cell's type is its declaration's,** never its first value's. A bare `*List` or `*Map` holds
  any element (`List[Anything?]`, `Map[Anything, Anything?]`).
- **`Anything` excludes null; `Anything?` admits it** (the user's lean, 2026-12-26). Today
  `x Anything = null` compiles.
- **A value read out of `Anything?` is used through `as`,** checked at run time against the tag
  every value carries:

  ```brevity
  list List[Anything?] = [1, 2, 3]
  i = list[0]                        \ Anything?
  j = list[0] as Integer             \ Integer, checked as it runs
  k = i * j                          \ refused: Anything? doesn't multiply
  l = (i as Integer) * j             \ compiles, checked as it runs
  ```

## Functions

On a value, a `!` function is the writing form of the one that returns a new value.

- `m[k]` reads `V | null` (`bracket-access-2026-11-30.md`).
- `Map.size`, `Map.keys`, `Map.values`, `Map.has?`, `Map.empty?`.
- `m.put(k, v)` and `m.remove(k)` return a new Map; `m.put!(k, v)` and `m.remove!(k)` write a
  `*Map`. Not `set`: `set` is a keyword and a keyword entry, and `<-` sets a cell.
- Two Maps are `==` when they hold equal values under the same keys.
- **Iterated sorted by key.** Insertion order means nothing. Decided in building it, for the
  user to confirm: an Integer key sorts before a Text key, Integers by value, Texts by their code
  points (their UTF-8 bytes' order, the same on every target).

## On the wire

A Map is its entries, sorted by key; `ty` says it is a Map, each entry spelled out as a List's
elements are (for now):

```
re: [["a", 1], ["b", true]], ty: ["%t", "Map", [["Text", "Integer"], ["Text", "Boolean"]]]
```

No tag on the value side: `%map` would mean nothing in a `re` or an `op`.

As a List's elements are, one entry is its pair alone, its tag that entry's; an empty Map is `[]`,
its tag `["%t", "Map"]`. A Map's type, as a declared slot writes it, is the same form,
`["%t", "Map", [K, V]]`, each entry a `(K, V)`; a Map read off the wire takes either.

```
re: ["a", 1], ty: ["%t", "Map", ["Text", "Integer"]]
re: [], ty: ["%t", "Map"]
```

## Keys

- **Text and Integer first.** Their native forms are canonical: a JS string or number, a Rust
  `String`, an Erlang binary or integer.
- **Any other value, later, by a canonical encoding,** the same on every target: the kind is part
  of the key (`"1"`, `1` and `1.0` are three keys); a number is its normalized lexeme; a List its
  elements in order; a term its type and fields sorted; an address its absolute spelling. Each
  target keeps its native map from that encoding to the key and the value (JS
  `Map<string, [k, v]>`, Rust `HashMap<String, (Value, Value)>`, an Erlang map on the binary).
  Native keys don't do: JS `Map` is reference-keyed, Rust's `Value` has a `Float` and so no `Eq`
  or `Hash`, and an Erlang term may not be canonical (a Decimal's scale).
- **Which representation a Map takes is a type's decision, made once in the front end**
  (`codegen-decides-nothing-2026-12-22.md`).
- **Address keys, later.** An address is spelled from where it is seen (`#<:>` is the sender's
  own), so a Map crossing to another actor, in one `.bv` file too, has its keys re-spelled and
  its table rebuilt on arrival. Allowed, with a warning (`src/warnings.js`) where a Map leaves
  its actor and its key type can hold an address (an actor's type, a function type, `Anything`, a
  union or a term holding one). A Map that stays in its actor keeps its table; addresses among
  its values aren't hashed and don't count.

## The HTML document's `data:`

`data:` takes a `Map[Text, Text]` (`src/codegen/browser/dom_documents.js`), not a run of named
slots: `div(data: { "role" => "main" })`. It settles `a-tuple-is-refused-as-a-slot-s-value`'s
block.

## Open

- Float keys: refused, or matched by their lexeme (`NaN`, `-0.0`).
- Composing a union at rest (`list = [1, "a"]`), a loosening for later.
- `List.contains` and its kin answer yes or no without a `?`, where `empty?` and `has?` take one.
