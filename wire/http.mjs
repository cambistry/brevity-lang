// `HTTP`, a service of the host beside `File`, `Dir` and `Command`, as the browser serves it
// (notes/http-is-a-host-service-2026-12-27.md): `get` reads a URL and replies its body as Text
// when it's answered. A status not 2xx replies `ex: { get: 'status 404' }`; no response,
// `ex: { get: 'failed' }`. Many are in flight at once, each replying as it's answered.
import { _bv_reply_of, _bv_args_of, _bv_op_tys } from '../src/codegen/javascript/runtime/wire.js';
import { httpDocument as document } from '../src/http_document.js';
import { opName, wireText, diskText } from './file.mjs';

export { document };

// The host's HTTP service. `post` sends a message from it; `fetch`, the way it reads a URL (the
// real one, or a stand-in in tests).
export function createHttp({ post, fetch = globalThis.fetch }) {
  const reply = (msg, re, ty) => post({ id: msg.id, ..._bv_reply_of(re, ty), to: msg.fr, fr: msg.to });
  const fail = (msg, why) => post({ id: msg.id, ex: { [opName(msg)]: why }, to: msg.fr, fr: msg.to });
  return {
    // A message to `HTTP` (rest: []): nothing is under it.
    receive(msg, fromFile, rest) {
      const op = opName(msg);
      if (rest.length || !Object.hasOwn(document.public, op)) return fail(msg, 'unhandled');
      const [url] = _bv_args_of(msg.op[0], _bv_op_tys(msg)?.[0]);
      if (typeof url !== 'string') return fail(msg, 'no url');
      return fetch(diskText(url)).then(
        (res) => (res.ok ? res.text().then((text) => reply(msg, [wireText(text)], ['Text'])) : fail(msg, `status ${res.status}`)),
        () => fail(msg, 'failed'),
      ).catch(() => fail(msg, 'failed'));
    },
  };
}
