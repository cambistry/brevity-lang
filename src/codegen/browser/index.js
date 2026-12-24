// Browser target runner.
//
// All actor compilation and execution happens inside a real Chromium page
// via the Playwright-backed harness. Each runner method is a round-trip
// into the browser; the return shapes match the JS target runner, so
// __tests__/helpers.js consumes the browser target identically.

import { codegen } from '../javascript/classes.js';
import { callHarness, getHarness } from './harness.js';
import { isList } from '../../type_enc.js';
import { compileAst } from '../../compile_ast.js';
import { wireStringify, wireParse } from '../wire_json.js';

// Normalize BigInt values for test output consistency with JSON-based targets.
function normalizeBigInts(val) {
  if (typeof val === 'bigint') {
    if (val >= Number.MIN_SAFE_INTEGER && val <= Number.MAX_SAFE_INTEGER) return Number(val);
    return val;
  }
  if (Array.isArray(val)) return val.map(normalizeBigInts);
  if (val !== null && typeof val === 'object') {
    // Its own keys, each defined: one named `__proto__` is a key, not a prototype.
    return Object.fromEntries(Object.entries(val).map(([k, v]) => [k, normalizeBigInts(v)]));
  }
  return val;
}

// A message or a value given an actor crosses into the page as wire text, read there by its
// numbers' lexemes as each target reads them (wire_json.js). A List arg is made its cells there.
const toWire = (v, list = false) => (v === undefined ? v : { wire: wireStringify(v), list });

function resolveConstructorArgs(ctx, source, constructorArgs, compileOptions = {}) {
  if (constructorArgs == null) return [];
  // The file's params as the front end types them (src/compile_ast.js), as codegen gets them.
  const { ast } = ctx.extract(source, { remotes: compileOptions.remotes });
  const tree = compileAst(ast, compileOptions, (t) => t);
  const fileActor = (tree.actors || []).find(a => !a.name);
  const params = fileActor?.initParams || [];
  if (Array.isArray(constructorArgs)) {
    return constructorArgs.map((v, i) => toWire(v, isList(params[i]?.ty)));
  }
  return params.map(p => toWire(constructorArgs[p.key || p.name], isList(p.ty)));
}

// An actor in the page. Its posts reach Node only on a round-trip, so `refresh`
// pulls what it has posted since (one may trail a send, made on handling a reply),
// with whether construction has finished (`built`) or failed.
async function liveActor(id) {
  const posts = [];
  const pending = [];
  let built = false;
  let failed = null;
  const take = (drained) => {
    posts.push(...drained.posts.map(p => normalizeBigInts(wireParse(p))));
    built = drained.built;
    if (drained.failed && !failed) failed = new Error(drained.failed);
  };
  // Pull construction-time posts (e.g., `new` emission) immediately so
  // the returned `posts` array is populated as tests expect.
  take(await callHarness('drainPosts', id));
  return {
    posts,
    get built() { return built; },
    get failed() { return failed; },
    send(msg) { pending.push(msg); },
    async sendAsync(msg) {
      if (failed) throw failed;
      pending.push(msg);
      take(await callHarness('sendBatchAndDrain', { id, msgs: pending.splice(0).map(m => toWire(m)) }));
    },
    async refresh() { take(await callHarness('drainPosts', id)); },
  };
}

export default {
  name: 'browser',
  codegen,
  runner: {
    async setup({ extract } = {}) {
      // Warm the harness: connect to the browser, start the server and runner page.
      await getHarness();
      return { extract };
    },

    async runActor(_ctx, { source, compileOptions = {}, receive }) {
      const posts = await callHarness('runActor', { source, compileOptions, receive: receive.map(m => toWire(m)) });
      return posts.map(p => normalizeBigInts(wireParse(p)));
    },

    async createActor(ctx, source, { compileOptions = {}, constructorArgs = null } = {}) {
      const args = resolveConstructorArgs(ctx, source, constructorArgs, compileOptions);
      const id = await callHarness('createActor', { source, compileOptions, args });
      return liveActor(id);
    },

    async compileActor(ctx, source, { compileOptions = {}, constructorArgs = null } = {}) {
      const args = resolveConstructorArgs(ctx, source, constructorArgs, compileOptions);
      const compiledId = await callHarness('compileActor', { source, compileOptions });
      return {
        async spawn() {
          const id = await callHarness('spawnCompiled', { compiledId, args });
          return liveActor(id);
        },
      };
    },

  },
};
