export { codegen, parseInterface } from './classes.js';
import { codegen } from './classes.js';
import { isList } from '../../type_enc.js';
import { compileAst } from '../../compile_ast.js';
import { wireStringify, wireParse } from '../wire_json.js';
import { _bv_cell } from './runtime/wire.js';

const tick = () => new Promise(r => setTimeout(r, 0));

// Normalize BigInt values for test output consistency with JSON-based targets.
// BigInt within safe integer range → Number; large BigInt stays as BigInt.
function normalizeBigInts(val) {
  if (typeof val === 'bigint') {
    if (val >= Number.MIN_SAFE_INTEGER && val <= Number.MAX_SAFE_INTEGER) return Number(val);
    return val;
  }
  if (Array.isArray(val)) return val.map(normalizeBigInts);
  if (val !== null && typeof val === 'object') {
    if (typeof val.toNumber === 'function' && 'c' in val && 's' in val) return val.toNumber();
    // Its own keys, each defined: one named \`__proto__\` is a key, not a prototype.
    return Object.fromEntries(Object.entries(val).map(([k, v]) => [k, normalizeBigInts(v)]));
  }
  return val;
}

// A message or a value given an actor as it would come off the wire: its numbers by their
// lexemes, as each target reads them (wire_json.js).
const offWire = (v) => (v === undefined ? v : wireParse(wireStringify(v), { check: true }));

// Cons-cell conversion: array → its cells (_bv_cell)
function _toConsList(arr) {
  if (arr === null || arr === undefined) return null;
  return arr.reduceRight((tail, head) => _bv_cell(head, tail), null);
}

function _coerceArg(value, type) {
  if (isList(type) && Array.isArray(value)) {
    return _toConsList(value);
  }
  return value;
}

function resolveConstructorArgs(ctx, source, constructorArgs, compileOptions = {}) {
  if (constructorArgs == null) return [];
  // The file's params as the front end types them (src/compile_ast.js), as codegen gets them.
  const { ast } = ctx.extract(source, { remotes: compileOptions.remotes });
  const tree = compileAst(ast, compileOptions, (t) => t);
  const fileActor = (tree.actors || []).find(a => !a.name);
  const params = fileActor?.initParams || [];
  if (Array.isArray(constructorArgs)) {
    return constructorArgs.map((v, i) => _coerceArg(offWire(v), params[i]?.ty));
  }
  // Named object: map to positional order via the file actor's initParams.
  return params.map(p => _coerceArg(offWire(constructorArgs[p.key || p.name]), p.ty));
}

let _moduleSeq = 0;
// The compiled text of a source with its options: the same input compiles to the same text, and a
// test's cases compile the same sources again and again (a pair run as local and remote, each case).
const _compiled = new Map();
function compiledJs(extract, compile, source, compileOptions) {
  const key = JSON.stringify([source, compileOptions]);
  if (_compiled.has(key)) return _compiled.get(key);
  const { ast } = extract(source, { remotes: compileOptions.remotes });
  const output = compile(ast, { ...compileOptions, target: 'js' });
  _compiled.set(key, output);
  return output;
}

async function loadModule(extract, compile, source, exportName = 'default', compileOptions = {}) {
  const output = compiledJs(extract, compile, source, compileOptions);
  // Append unique comment to bust data: URL import cache
  const unique = output + `\n// _seq${_moduleSeq++}`;
  const dataUrl = `data:text/javascript;charset=utf-8,${encodeURIComponent(unique)}`;
  const mod = await import(dataUrl);
  return mod[exportName];
}

export default {
  name: 'js',
  codegen,
  runner: {
    setup({ extract, compile }) {
      return { extract, compile };
    },

    async runActor(ctx, { source, exportName = 'default', compileOptions = {}, receive }) {
      const Actor = await loadModule(ctx.extract, ctx.compile, source, exportName, compileOptions);
      const posts = [];
      const binding = { post: msg => posts.push(normalizeBigInts(msg)) };
      const actor = await Actor.create(binding);
      for (const msg of receive) {
        actor.receive(offWire(msg));
        await tick();
      }
      return posts;
    },

    async createActor(ctx, source, { exportName = 'default', compileOptions = {}, constructorArgs = null } = {}) {
      const Actor = await loadModule(ctx.extract, ctx.compile, source, exportName, compileOptions);
      const args = resolveConstructorArgs(ctx, source, constructorArgs, compileOptions);
      const posts = [];
      const pending = [];
      // Construction may wait on a reply from another actor (a class block's
      // \`$extend\`): the actor is live as soon as it exists, so it's handed back
      // once construction finishes or settles waiting. A failure later is kept, and
      // thrown at the next send.
      let instance = null;
      let failed = null;
      const binding = { post: msg => posts.push(normalizeBigInts(msg)), created: (i) => { instance = i; } };
      const ready = Actor.create(binding, ...args);
      // What it fails with may be a reply's `ex`: thrown as an Error, as on every target.
      ready.catch((err) => { failed = err instanceof Error ? err : new Error(`construction failed: ${JSON.stringify(err)}`); });
      await Promise.race([ready, (async () => { for (let i = 0; i < 20; i++) await tick(); })()]);
      if (failed) throw failed;
      let built = false;
      ready.then(() => { built = true; }, () => { built = true; });
      return {
        get failed() { return failed; },
        // Whether construction has finished (or failed): it may be waiting on a reply.
        get built() { return built; },
        send(msg) { pending.push(msg); },
        // An actor whose construction failed is gone: the send it fails on resolves,
        // and a send to it after that throws (as on every target).
        async sendAsync(msg) {
          if (failed) throw failed;
          pending.push(msg);
          for (const m of pending) {
            instance.receive(offWire(m));
            await tick(); await tick();
          }
          pending.length = 0;
        },
        // Messages that arrive together: each received in the same turn, nothing run between.
        async sendTogether(msgs) {
          if (failed) throw failed;
          for (const m of msgs) instance.receive(offWire(m));
          await tick(); await tick();
        },
        posts,
      };
    },

    async compileActor(ctx, source, { exportName = 'default', compileOptions = {}, constructorArgs = null } = {}) {
      const Actor = await loadModule(ctx.extract, ctx.compile, source, exportName, compileOptions);
      const args = resolveConstructorArgs(ctx, source, constructorArgs, compileOptions);
      return {
        async spawn() {
          const posts = [];
          const pending = [];
          const binding = { post: msg => posts.push(normalizeBigInts(msg)) };
          const instance = await Actor.create(binding, ...args);
          return {
            send(msg) { pending.push(msg); },
            async sendAsync(msg) {
              pending.push(msg);
              for (const m of pending) {
                instance.receive(offWire(m));
                await tick(); await tick();
              }
              pending.length = 0;
            },
            // Messages that arrive together: each received in the same turn, nothing run between.
            async sendTogether(msgs) {
              for (const m of msgs) instance.receive(offWire(m));
              await tick(); await tick();
            },
            posts,
          };
        },
      };
    },
  },
};
