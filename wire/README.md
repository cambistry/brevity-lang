# wire

Builds a Brevity app and runs it beside the actors it uses.

```sh
npm run wire -- build kanban/bv     # or `wire build kanban/bv`, after `npm link`
npm run wire -- run kanban/bv
npm run wire -- run kanban/bv/board
npm run wire -- run kanban/bv --print inbox   # what follows the actor is the app's: Command.args
```

An app is the actor a path names, read from the repo's root (`wire.json` here), as a `use` path names one: a `.bv` file, or a folder, for its `__main__.bv`. The actor's folder is the app's: its `/` paths start there, and its build is there. `build` writes `<folder>/.wire-build/__main__.bv.build/build.mjs` (for `kanban/bv`); `run` builds, then loads the root: its body runs, and that is the program. Every file is built at launch, so a compile error stops it there.

## Actors beside the app

A `use` path names an actor: `./x` and `../x` from the file that uses it, `/x` from the app's root. Without an extension it's the one file of that name in a language wire loads, or a folder's `__main__`, and two of them is an error; with one (`./x.mjs`) it's that file exactly, so implementations in several languages can sit side by side. A folder's actor is named by the folder, and its address is the folder's (`/parts`, never `/parts/__main__`): a path naming `__main__` is an error.

A `.bv` actor is built as the root is, and its interface types the `use`; it runs beside the root as an actor of its own, one per file however many use it, and its own `use`s are read from where it is. It comes into existence with the first message sent to it: its body runs, then that message is handled, and messages that arrive meanwhile wait, but for a call at a function the body has passed out, which is answered while the body runs (notes/a-function-passed-out-is-called-back-2026-12-18.md). So such a function reads only the names bound above the line that passes it: `fn = () -> r`, then `x Integer = S.f(&fn)`, then `r Integer = 5` is a compile error, `'r' is read before its declaration (by 'x', through 'fn')` ([`init_order.test.js`](../__tests__/front/classes/init_order.front.test.js), [`callback.test.js`](../__tests__/wire/callback/callback.test.js)). A `use` alone makes nothing. A `.mjs` module is a Wire actor itself:

```js
export const document = { public: { env: ['=f', { args: { name: 'Text', fallback: 'Text' }, re: 'Text', writes: false }] } };
export default { document, create(binding) { return { receive(msg) { binding.post({ id: msg.id, re: […], ty: […], to: msg.fr }); } }; } };
```

`document` is the actor's service document, as a Brevity actor's is; it types the `use`. `binding.post` sends a message, `binding.process` is the process it runs in, and `binding.timers` its timers (`setInterval`, `clearInterval`, `setTimeout`, `clearTimeout`, `now`), and `binding.spawn` runs a command (Node's `spawnSync`): stand-ins in tests, so they tick and run by hand. An actor that holds something past its messages (an interval) ends it in a `close()` of its own, which the host calls as it closes (`kanban/bv/system/clock.mjs`). An actor answers a subscription by replying on its id, once per change (`kanban/bv/system/clock.mjs`, `kanban/bv/system/terminal.mjs`). A List arrives as its cells (`head`, `tail`), not an array. Messages pass as objects: an Integer is a BigInt. A call of no args is its name, `op: 'f'`; one with args a one-key object, `op: { f: args }`, its args collapsed as a reply is and its `ty` reduced: one arg is `{ f: v }` with its tag alone, several `{ f: [a, b] }` (notes/wire-op-call-object-2026-12-15.md). A reply collapses: one value is `re: v, ty: t`, named values only `re: { k: v }, ty: { k: t }`; one in brackets is refused. Apps in one host share an actor they both use.

## Services wire provides

`File` is wire's own, as `HTML` is a browser's: a program says `use File` and writes `config = File("./config.json")`; an actor beside it sends `$new` to `File`. Either way the host hands out one representative per path, so writes are serialised and every watcher sees every change, through the File or on disk. A path keeps its extension: `./` and `../` from the file that names it, `/` from the app's root.

```brevity
t Text = config                      \ its text (null for a missing file)
text, version = config.read()        \ and its version, a hash of the content
config <- "{}"                       \ one unconditional write
r Text = config.write!("{}", if: v)  \ "ok", or "conflict" if the version isn't v
r Text = config.delete!(if: v)       \ the same; deleting a missing file is "ok"
:path, :modified = config            \ its metadata (and :created_at)
sub config.read, (t Text | null, v Text | null) -> { … }   \ now, and on every change
```

A File may be given the type of what it holds, `File[Lines]("./columns")`, a type of one Text field. Its uses then go through that type on the program's side: `xs List[Text] = columns`, `columns.lines <- xs` (read, put, and a write on condition the version read hasn't moved, else `conflict`), `columns <- Lines.from(xs)` (one unconditional write).

The protocol is in `wire/file.mjs`. Actors beside an app read and write files through it, never through Node's `fs`.

`Dir` is wire's too: a collection of files named by a glob of `*` and `**`, one representative per glob. Its base is the glob's leading folder with no wildcard, and a key is a matching file's path from it, extension and all: `./tickets/**/*.md` keys `a/b/x.md`. It answers `names` (the keys, sorted) and `path` (the base, from the app's root, also in `$new`'s reply). Its entry `Dir:N:[key]` is the File of that path and answers as one; a key the glob can't match fails. `$sub` on `names` hears the listing now and on every change; `$sub` on the Dir hears each entry that changes, with its text, or null once it's deleted. `$unsub`, with the `id` and the `to` of a `$sub`, ends it, here as on a File's `read`: nothing is replied. The protocol is in `wire/dir.mjs` (`notes/dir-names-entries-and-path-2026-12-01.md`).

```brevity
use Dir
tickets = Dir[Doc]("./tickets/*.md")         \ a Dir of Docs: a type of one Text field
ns List[Text] = tickets.names                \ the keys
:path = tickets                              \ the base
d Doc | null = tickets[k]                    \ an entry, read as a Doc (null when missing)
tickets[k] <- d                              \ written whole: created or replaced
r Text = tickets[k].write!(d, if: null)      \ created only if absent, else "conflict"
r Text = tickets[k].delete!()
sub tickets[k], (d Doc | null) -> { … }      \ one entry, now and on every change
sub tickets, (k Text, d Doc | null) -> { … } \ each entry that changes
sub tickets.names, (ns List[Text]) -> { … }  \ the listing
s Text = tickets[k].meta.status              \ through Doc's views, as on a File of Doc
tickets[k].meta.status!("review")            \ a write on the version read, else conflict
```

An entry is read, written, sent a File call or subscribed to; it isn't held as a value.

`HTTP` is wire's too, as it is a browser's: `use HTTP` and `HTTP.get(url)`, which replies the response's body as Text once it's answered; a status not 2xx is `ex: { get: 'status 404' }`, no response `ex: { get: 'failed' }`. Many reads are in flight at once, each answered as it comes. `start`'s `fetch` option is a stand-in for tests (`wire/http.mjs`, `notes/http-is-a-host-service-2026-12-27.md`).

## Targets

`--target` names the language every `.bv` actor of the app is built in: `js` (the default), `erlang` or `rust`.

```sh
npm run wire -- run --target erlang kanban/bv --print
npm run wire -- build --target rust kanban/bv
```

Each target's build sits beside the others' in the source's `.build` folder, with a record of what it was built from (`build.mjs.json` beside `build.mjs`), so switching target rebuilds nothing the other targets built.

- **js:** `build.mjs`, a module loaded into the host.
- **erlang:** `build.erl`, compiled to `build.beam` (`erl` on the path). Every erlang actor runs in one VM the host starts, through `src/codegen/erlang/brevity_router.erl`, compiled with the shared runtime into `.wire-build/erlang`.
- **rust:** `build.rs`, built by cargo, optimised, to the binary `build` (in a cargo workspace at `.wire-build/rust`). Each actor is a process of its own.

Messages to and from an erlang or rust actor cross as JSON lines, an Integer as a bare number (`src/codegen/wire_json.js`). The `.mjs` actors run in the host on every target. One target an app: a file in one language beside files in another is outside it.

## Tests

`npm run test:wire` (`__tests__/wire/`: build, run, messaging and targets, against fixture projects) and `npm run test:board` (`kanban/bv/__tests__/`). `npm run test` runs both after the compiler's suites.
