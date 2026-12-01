// brevity.js — browser entry point.
//
// Two roles:
//
//   1. Live browser: auto-bootstrap on DOMContentLoaded.
//      Finds every <script type="text/brevity">, compiles, runs via start().
//
//   2. Test harness: exposes window.__bv_harness__ so Playwright-driven
//      tests can run actors inside a real Chromium instance. Mirrors the
//      runner surface in src/codegen/browser/index.js one-for-one.
//
// The compiler runs in-page. Source is clean ESM with no Node builtins,
// so the browser fetches it directly via relative imports — no bundler.

import { tokenize } from '../../lexer.js';
import { parse } from '../../parser.js';
import { validate } from '../../validate.js';
import { renamePublicClasses, validateWithSourceNames } from '../../subclass.js';
import { codegen as jsCodegen } from '../javascript/classes.js';
import { start } from './runtime.js';
import { _opre_quote as quote, _opre_resolve as resolve, _opre_map_bracketed as mapBracketed } from '../opre_tokens.js';
import { runExtractPasses } from '../../extract_passes.js';
import { withInstanceTypes } from '../../type_enc.js';
import { documentClassTypes } from '../../service_doc.js';
import { settleOverrideTables } from '../../service_shape.js';
import { reserveClosureSelectors } from '../lambda_numbers.js';
import { collectWarnings } from '../../warnings.js';

const tick = () => new Promise(r => setTimeout(r, 0));

// BigInt can't cross the Playwright CDP boundary; normalize to Number when safe.
function normalizeBigInts(val) {
  if (typeof val === 'bigint') {
    if (val >= Number.MIN_SAFE_INTEGER && val <= Number.MAX_SAFE_INTEGER) return Number(val);
    return val;
  }
  if (Array.isArray(val)) return val.map(normalizeBigInts);
  if (val !== null && typeof val === 'object') {
    if (typeof val.toNumber === 'function' && 'c' in val && 's' in val) return val.toNumber();
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = normalizeBigInts(v);
    return out;
  }
  return val;
}

// As index.js: `remotes` lets the parse know a parent class from another file.
export function extract(source, { remotes = null } = {}) {
  const tokens = tokenize(source);
  const ast = parse(tokens, { remotes });
  withInstanceTypes(ast.instanceTypes, () => runExtractPasses(ast));
  return { ast };
}

// The compiler's warnings go to the caller's list (\`options.warnings\`), or to the
// console when it passes none.
export function compile(ast, options = {}) {
  const warnings = options.warnings ?? [];
  const code = collectWarnings(warnings, () => compileWith(ast, options));
  if (!options.warnings) for (const w of warnings) console.warn(`warning: ${w.message}${w.line === undefined ? '' : ` (line ${w.line})`}`);
  return code;
}

function compileWith(ast, options) {
  if (!ast.instanceTypes) Object.defineProperty(ast, 'instanceTypes', { value: new Set(), configurable: true, enumerable: false });
  const remotes = Array.isArray(options.remotes) ? options.remotes.map(r => [r?.path, r?.service]) : Object.entries(options.remotes || {});
  for (const [path, service] of remotes) if (service && typeof service === 'object') documentClassTypes(service, path, ast.instanceTypes);
  return withInstanceTypes(ast.instanceTypes, () => {
    settleOverrideTables(ast);
    renamePublicClasses(ast);
    validateWithSourceNames(validate, ast, options);
    // As index.js: a lambda's arm skips the `@N` a lifted closure already names.
    reserveClosureSelectors(ast);
    return jsCodegen(ast, options);
  });
}

async function compileAndLoad(source, compileOptions = {}) {
  const { ast } = extract(source, { remotes: compileOptions.remotes });
  const output = compile(ast, { ...compileOptions, target: 'browser' });
  const dataUrl = `data:text/javascript;charset=utf-8,${encodeURIComponent(output)}`;
  const mod = await import(/* webpackIgnore: true */ dataUrl);
  return mod.default;
}

// ── In-page test harness ────────────────────────────────────────────────────
//
// Lives on window.__bv_harness__. Each call is one round-trip from Node-side
// Playwright into the page. Handles are id-keyed, stored in `handles`.
//
// The harness is the global boundary for each spawned actor: the node that
// replaces the leading `:` (self) with the actor's own address, `selfAddr` (see
// notes/opre-colon-separator-2026-11-14.md):
//
//   - Payload `#<:x>` → `#<selfAddr:x>`; self `#<:>` → `#<selfAddr>`.
//   - `ty` has no brackets: a relative tag (`:`, `:Box`, `:Point`) is
//     resolved whole.
//   - Missing `from` → selfAddr; a relative `from: ':x'` → `selfAddr:x`.
//   - Any address that doesn't start with `:` is global and passes through,
//     `to` included (the sender writes it in its own DI frame, 'HTML:div').

const handles = new Map();
const compiled = new Map();
let nextId = 0;

function rewriteLocalTags(v, selfAddr) {
  if (typeof v === 'string') return resolve(v, selfAddr);
  if (Array.isArray(v)) return v.map(x => rewriteLocalTags(x, selfAddr));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rewriteLocalTags(x, selfAddr)]));
  return v;
}

function rewriteLocalPayload(v, selfAddr) {
  if (typeof v === 'string') return mapBracketed(v, a => resolve(a, selfAddr));
  if (Array.isArray(v)) return v.map(x => rewriteLocalPayload(x, selfAddr));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rewriteLocalPayload(x, selfAddr)]));
  return v;
}

function rewriteLocalAddresses(msg, selfAddr) {
  const { ty, ...rest } = msg;
  const self = quote(selfAddr);
  const out = rewriteLocalPayload(rest, self);
  if ('ty' in msg) out.ty = rewriteLocalTags(ty, self);
  if (out.from == null || out.from === '') out.from = self;
  else if (typeof out.from === 'string') out.from = resolve(out.from, self);
  return out;
}

// Translation is opt-in: passing compileOptions.selfAddr enables parent-
// layer translation (fill from, prepend local from, rewrite payload
// addresses). Without it, posts flow through untouched — existing tests
// that assert exact message shape stay unaffected.
function wrapBindingPost(posts, selfAddr) {
  if (!selfAddr) return { post: msg => posts.push(msg) };
  return {
    post: msg => posts.push(rewriteLocalAddresses(normalizeBigInts(msg), selfAddr)),
  };
}

async function runActor({ source, compileOptions = {}, receive = [] }) {
  const ActorClass = await compileAndLoad(source, compileOptions);
  const posts = [];
  const binding = wrapBindingPost(posts, compileOptions.selfAddr);
  const actor = await ActorClass.create(binding);
  for (const msg of receive) {
    actor.receive(msg);
    await tick();
  }
  return posts.map(normalizeBigInts);
}

async function createActor({ source, compileOptions = {}, args = [] }) {
  const ActorClass = await compileAndLoad(source, compileOptions);
  return spawn(ActorClass, compileOptions.selfAddr, args);
}

// As the JS runner: construction may wait on a reply from another actor (a class
// block's `$extend`), so the actor is handed back once construction finishes or
// settles waiting. A failure later is kept, and thrown at the next send.
async function spawn(ActorClass, selfAddr, args) {
  const posts = [];
  const binding = wrapBindingPost(posts, selfAddr);
  const h = { instance: null, posts, drained: 0, built: false, failed: null };
  binding.created = (i) => { h.instance = i; };
  const ready = ActorClass.create(binding, ...args);
  ready.then(
    (i) => { h.instance ??= i; h.built = true; },
    // What it fails with may be a reply's `ex`: kept as a message, to cross the page boundary.
    (err) => { h.built = true; h.failed = err instanceof Error ? err.message : `construction failed: ${JSON.stringify(err)}`; },
  );
  await Promise.race([ready.catch(() => {}), (async () => { for (let i = 0; i < 20; i++) await tick(); })()]);
  if (h.failed) throw new Error(h.failed);
  const id = String(++nextId);
  handles.set(id, h);
  return id;
}

// Posts since the last drain, and whether construction has finished or failed.
function drain(h) {
  const fresh = h.posts.slice(h.drained);
  h.drained = h.posts.length;
  return { posts: fresh.map(normalizeBigInts), built: h.built, failed: h.failed };
}

// An actor whose construction failed is gone: the send it fails on resolves, and
// a send to it after that throws (as on every target).
async function sendBatchAndDrain({ id, msgs }) {
  const h = handles.get(id);
  if (!h) throw new Error(`brevity.js: no actor handle ${id}`);
  if (h.failed) throw new Error(h.failed);
  for (const msg of msgs) {
    h.instance.receive(msg);
    await tick(); await tick();
  }
  return drain(h);
}

function drainPosts(id) {
  const h = handles.get(id);
  if (!h) throw new Error(`brevity.js: no actor handle ${id}`);
  return drain(h);
}

async function compileActor({ source, compileOptions = {} }) {
  const ActorClass = await compileAndLoad(source, compileOptions);
  const id = String(++nextId);
  compiled.set(id, { ActorClass, selfAddr: compileOptions.selfAddr });
  return id;
}

async function spawnCompiled({ compiledId, args = [] }) {
  const entry = compiled.get(compiledId);
  if (!entry) throw new Error(`brevity.js: no compiled actor ${compiledId}`);
  return spawn(entry.ActorClass, entry.selfAddr, args);
}

// Reset state between test invocations that want full isolation. Tests
// generally don't call this; handles just accumulate and are GC'd when the
// page is torn down at worker shutdown.
function reset() {
  handles.clear();
  compiled.clear();
  nextId = 0;
}

globalThis.__bv_harness__ = {
  extract,
  compile,
  runActor,
  createActor,
  sendBatchAndDrain,
  drainPosts,
  compileActor,
  spawnCompiled,
  reset,
};

// ── Live-page bootstrap ─────────────────────────────────────────────────────

async function bootstrap() {
  try {
    // Pages can populate globalThis.__bv_init_options__ before brevity.js
    // loads to inject extra constructor args into every file actor (e.g.
    // a `:Peers` handle from a hosting bridge). Actors that don't declare
    // matching params silently ignore the extras — JS arity is permissive.
    const opts = (typeof globalThis !== 'undefined' && globalThis.__bv_init_options__) || {};
    const fileActorArgs = Array.isArray(opts.fileActorArgs) ? opts.fileActorArgs
      : (opts.peers ? [opts.peers] : []);
    const page = await start(document, { extract, compile, fileActorArgs });
    globalThis.brevity = page;
  } catch (err) {
    console.error('brevity.js bootstrap failed:', err);
    globalThis.__bv_bootstrap_error__ = String(err && err.stack || err);
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
}
