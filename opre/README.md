# opre

Builds a Brevity app and runs it beside the actors it uses.

```sh
npm run opre -- build kanban/bv     # or `opre build kanban/bv`, after `npm link`
npm run opre -- run kanban/bv
```

An app is named by its folder, read from the repo's root (`opre.json` here). Its root actor
is `main.bv`. `build` writes `<app>/.opre-build/main.bv.build/build.mjs`; `run` builds, then
starts the root, sending it `start.` if it answers that.

## Actors beside the app

A `use` path names an actor, not its file: `./x` and `../x` from the file that uses it, `/x`
from the app's root. It is a `.bv` file or a `.mjs` module that is an opre actor:

```js
export const document = { public: { env: [{ args: [{ name: 'Text', fallback: 'Text' }], re: ['Text'], writes: false }] } };
export default { document, create(binding) { return { receive(msg) { binding.post({ id: msg.id, re: […], ty: […], to: msg.from }); } }; } };
```

`document` is the actor's service document, as a Brevity actor's is; it types the `use`.
`binding.post` sends a message, and `binding.process` is the process it runs in. Messages pass
as objects: an Integer is a BigInt. Apps in one host share an actor they both use.

An app may name each file's target in its own `opre.json` (`{ "targets": { "main.bv": "js" } }`);
opre builds js so far.

## Tests

`npm run test:opre` (`__tests__/opre/`: build, run and messaging, against fixture projects) and
`npm run test:board` (`kanban/bv/__tests__/`). Neither is part of `npm run test`.
