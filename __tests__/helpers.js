import vm from 'vm';
import { readdirSync, existsSync, appendFileSync, rmSync } from 'fs';
import { createHash } from 'crypto';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { extract, compile } from '../index.js';
import { workspaceOf } from '../src/build_root.js';
import { _addr_split as _addrSplit, _addr_join as _addrJoin, _addr_quote as _addrQuote, _addr_resolve as _addrResolve, _addr_map_bracketed as _addrMap } from '../src/codegen/wire_tokens.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const WORKER_ID = process.env.JEST_WORKER_ID || '1';

// ── Target discovery ────────────────────────────────────────────────────────

const _targetName = globalThis.BREVITY_TARGET || process.env.BREVITY_TARGET || 'js';

// Find the codegen directory whose descriptor matches this target name.
// The directory name may differ from the target name (e.g., 'javascript' dir → 'js' target).
const codegenDir = join(ROOT, 'src', 'codegen');
let _descriptor;
for (const entry of readdirSync(codegenDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const indexPath = join(codegenDir, entry.name, 'index.js');
  if (!existsSync(indexPath)) continue;
  const mod = await import(indexPath);
  if (mod.default?.name === _targetName) { _descriptor = mod.default; break; }
}
if (!_descriptor) throw new Error(`No codegen target found for '${_targetName}'`);

const _runner = _descriptor.runner;
// Per-workstation override: `export BREVITY_SPAWN_TIMEOUT_MS=120000` for slow boxes.
const SPAWN_TIMEOUT_MS = Number(process.env.BREVITY_SPAWN_TIMEOUT_MS) || 60000;
const _ctx = await _runner.setup({ workerId: WORKER_ID, baseDir: ROOT, extract, compile, spawnTimeoutMs: SPAWN_TIMEOUT_MS });

// Teardown: kill persistent VMs (e.g. Erlang router) when test file completes
afterAll(() => { if (_ctx.teardown) _ctx.teardown(); });

// ── freshRunner: a runner on a new workspace ────────────────────────────────

// A runner on a workspace made for it, as a new worker's is (a rust one starts as a clone of the
// first worker's, src/codegen/rust/index.js): its first build is a new worker's. `discard` removes
// the workspace and what it built, so the next run makes it anew.
export async function freshRunner() {
  // One a run that stopped short left is made anew too.
  rmSync(workspaceOf(_targetName, 'fresh'), { recursive: true, force: true });
  const ctx = await _runner.setup({ workerId: 'fresh', baseDir: ROOT, extract, compile, spawnTimeoutMs: SPAWN_TIMEOUT_MS });
  return {
    createActor: (source) => _runner.createActor(ctx, source),
    discard() { ctx.teardown?.(); ctx.discard?.(); },
  };
}

// ── compileSource: extract + compile in one call ────────────────────────────
//
// `fileName` is folded into compile options so class-as-value codegen sees the
// same surface as a real (filesystem-rooted) compile. Required only when the
// source references class as a bare value.

export function compileSource(source, options = {}) {
  const { fileName, ...rest } = options;
  const compileOptions = fileName === undefined ? rest : { ...rest, fileName };
  const { ast, interface: iface } = extract(source, { remotes: compileOptions.remotes });
  const output = compile(ast, compileOptions);
  return { output, interface: iface };
}

// ── run: execute raw JS code ────────────────────────────────────────────────

export function run(code) {
  vm.runInNewContext(code);
}

// ── runActor: single-actor primitive ────────────────────────────────────────

export async function runActor(args) {
  const receive = Array.isArray(args.receive) ? args.receive : [args.receive];
  return _runner.runActor(_ctx, { ...args, receive });
}

// ── runActors: multi-actor primitive ────────────────────────────────────────
//
// Several actors, each a separately compiled source spawned live (createActor),
// wired to each other by name: what one posts to `name…` is delivered to the actor
// of that name, and anything else is external. Every target runs it the same way.
//
//   const net = await runActors({ svc: { source, compileOptions }, main: { … } });
//   await net.send('main', { id: '1', op: 'go', fr: 'c' });
//   net.external   // what was posted to no actor of the network, in order
//
// Each actor sits at the global boundary, as a file actor does: what it sends
// relative to itself (`:x`, in `fr`, in a payload's addresses, in `ty`) is
// `name:x` on the way out; the receiver gets `to` relative to itself (`:rest`).
// `messages` ([[name, msg], …]) are sent in order first. A send to an actor whose
// construction failed throws. See
// notes/multi-actor-test-harness-2026-04-20.md.

const _addrInbound = (address, name) => {
  const head = _addrQuote(name);
  if (address === head) return ':';
  return typeof address === 'string' && address.startsWith(head + ':') ? address.slice(head.length) : address;
};

export async function runActors(actors, { messages = [] } = {}) {
  const names = Object.keys(actors);
  const live = {};
  for (const name of names) {
    const { source, compileOptions = {}, fileName } = actors[name];
    live[name] = await createActor(source, { compileOptions, ...(fileName !== undefined && { fileName }) });
  }
  const seen = Object.fromEntries(names.map(n => [n, 0]));
  const failures = {};
  const external = [];
  const globalize = (v, self) => {
    if (typeof v === 'string') return _addrMap(v, (a) => _addrResolve(a, self));
    if (Array.isArray(v)) return v.map(x => globalize(x, self));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, globalize(x, self)]));
    return v;
  };
  const globalizeTy = (v, self) => {
    if (typeof v === 'string') return _addrResolve(v, self);
    if (Array.isArray(v)) return v.map(x => globalizeTy(x, self));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, globalizeTy(x, self)]));
    return v;
  };
  // Route what each actor posted since last time; true if anything moved.
  const pump = async () => {
    let moved = false;
    for (const name of names) {
      const actor = live[name];
      // A target whose posts arrive only on a round-trip (browser) pulls them.
      await actor.refresh?.();
      while (seen[name] < actor.posts.length) {
        const msg = actor.posts[seen[name]++];
        moved = true;
        const tokens = typeof msg.to === 'string' && !msg.to.startsWith(':') ? _addrSplit(msg.to) : [];
        const target = tokens.length && Object.hasOwn(live, tokens[0]) ? tokens[0] : null;
        if (!target) { external.push(msg); continue; }
        const self = _addrQuote(name);
        const { fr: from, ty, as } = msg;
        const rest = { ...msg };
        for (const k of ['to', 'fr', 'ty', 'as']) delete rest[k];
        const forwarded = {
          ...globalize(rest, self),
          ...(tokens.length > 1 && { to: _addrJoin([null, ...tokens.slice(1)]) }),
          fr: from ? _addrResolve(from, self) : self,
          // An address under the receiver comes in relative to it, as it went out.
          ...(as !== undefined && { as: _addrInbound(_addrResolve(as, self), target) }),
          ...(ty !== undefined && { ty: globalizeTy(ty, self) }),
        };
        // A delivery the receiver fails on (it exits): it takes nothing more.
        if (failures[target]) continue;
        try { await live[target].sendAsync(forwarded); } catch (err) { failures[target] = err; }
      }
    }
    return moved;
  };
  // Until nothing moves for a few turns: an in-process target may still be working.
  // An actor still being built (waiting on a reply, a target that says so) isn't idle.
  const building = () => names.some(n => live[n].built === false);
  const settle = async () => {
    for (let idle = 0, turns = 0; idle < 3 && turns < 10000; turns++) {
      if (await pump()) { idle = 0; continue; }
      if (!building()) idle++;
      await new Promise(r => setTimeout(r, 0));
    }
  };
  await settle();
  const net = {
    external,
    actors: live,
    // An actor whose construction failed takes no message: the send throws.
    async send(name, msg) {
      if (!Object.hasOwn(live, name)) throw new Error(`runActors: no actor '${name}'`);
      const failed = failures[name] ?? live[name].failed;
      if (failed) throw new Error(`runActors: '${name}' failed: ${failed?.message ?? failed}`);
      await live[name].sendAsync(msg);
      await settle();
    },
  };
  for (const [name, msg] of messages) await net.send(name, msg);
  return net;
}

// ── expectLocalAndRemote: a parent here, and in another file ────────────────
//
// The same steps against `local`, a file that declares its parents itself, and
// against `child`, whose parents are in `parent`, another file it `use`s at `path`
// (compiled against that file's published doc, the two run with runActors). Each
// input goes to the file; each output is checked against both: what the file posts,
// and what the pair posts to no actor of it. See notes/wire-extend-and-as-2026-11-20.md
// ("The semantics are layers, local parents included").
//
//   await expectLocalAndRemote({ local, parent, child },
//     { input: { id: '1', op: 'go', fr: 'c' } },
//     { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
//   );

export async function expectLocalAndRemote(pair, ...steps) {
  await expectActorBehavior(await createActor(pair.local), ...steps);
  const net = await localAndRemote(pair);
  let seen = 0;
  for (const { input, output } of steps) {
    if (input) await net.send('main', input);
    else expect(net.external[seen++]).toEqual(output);
  }
  expect(net.external.length).toBe(seen);
}

// The pair's two files, run together: the parent at `path`, the child compiled against its doc.
function localAndRemote({ parent, child, path = 'svc' }) {
  return runActors({
    [path]: { source: parent },
    main: { source: child, compileOptions: { remotes: [{ path, service: extract(parent).interface.service }] } },
  });
}

// The pair's three files compiled before its cases (in a `beforeAll`): a target keeps a compile
// (the js runner by its source, rust by its code), so the first case doesn't pay for all three.
export async function compileLocalAndRemote(pair) {
  await createActor(pair.local);
  await localAndRemote(pair);
}

// ── createActor: compile once, send many ────────────────────────────────────
//
// `expects` runs an expectActorBehavior-shaped step list with the cursor
// starting at 0, so construction-time emissions (the `new` the actor emits
// during file-init) are assertable directly. Use the natural ordering:
//   { output: `new` outbound }   — the actor's construction emission
//   { input:  `new` reply }      — the test's response with the instance addr
//
// `fileName` declares the wire path this source pretends to live at
// (e.g. './c'). The class is provisioned with that address at construction
// so `class` in value position can render it. Required only when class-as-value
// is referenced; absent that, the address is never read.

export async function createActor(source, opts = {}) {
  _auditFixture(source, opts);
  const { expects, ...rest } = _liftFileName(opts);
  const actor = await _runner.createActor(_ctx, source, rest);
  if (expects) await _expectActorBehaviorFromIndex(actor, 0, ...expects);
  return actor;
}

// `fileName` is the test-ergonomic surface; it folds into compileOptions so
// the codegen sees it the same way a real (filesystem-rooted) compile would.
function _liftFileName(opts) {
  const { fileName, compileOptions, ...rest } = opts;
  if (fileName === undefined) return opts;
  return { ...rest, compileOptions: { ...(compileOptions || {}), fileName } };
}

// ── Fixture audit ───────────────────────────────────────────────────────────
// Each distinct runtime source a file compiles is one Rust build. With BV_FIXTURE_AUDIT set to
// a file, each compile appends its test file and a hash of its source and options, for
// scripts/fixture_audit.mjs to count (npm run test:fixtures).
function _auditFixture(source, opts) {
  const out = process.env.BV_FIXTURE_AUDIT;
  if (!out) return;
  const hash = createHash('sha1').update(JSON.stringify([source.trim(), opts?.compileOptions ?? null, opts?.fileName ?? null])).digest('hex').slice(0, 12);
  appendFileSync(out, `${expect.getState().testPath}\t${hash}\n`);
}

// ── compileActor: compile once, spawn many ──────────────────────────────────

const _compiledCache = new Map();

export async function compileActor(source, opts = {}) {
  _auditFixture(source, opts);
  const key = source.trim();
  if (Object.keys(opts).length === 0 && _compiledCache.has(key)) return _compiledCache.get(key);
  const result = await _runner.compileActor(_ctx, source, opts);
  if (Object.keys(opts).length === 0) _compiledCache.set(key, result);
  return result;
}

// ── inNameOrder: a value whose Tuples' names are in this order ─────────────
// A Tuple's names go on the wire sorted (notes/object-model-2026-12-02.md), which
// `toEqual` can't see: as an expected value, this matches what equals `expected` with
// every object's names in the order they're written in it.
export function inNameOrder(expected) {
  const order = (v) => (Array.isArray(v) ? v.map(order)
    : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => [k, order(x)]) : v);
  const text = (v) => JSON.stringify(order(v), (_, x) => (typeof x === 'bigint' ? `${x}n` : x));
  return {
    asymmetricMatch: (actual) => text(actual) === text(expected),
    toAsymmetricMatcher: () => `inNameOrder(${text(expected)})`,
  };
}

// ── expectBehavior: compile to live actor, assert reply ─────────────────────

export async function expectBehavior(script, ...steps) {
  const actor = await (await compileActor(script)).spawn();
  await expectActorBehavior(actor, ...steps);
}

// ── expectActorBehavior: send to live actor, assert reply ───────────────────

// Its outputs, as they came: a later step can answer one by its id.
export async function expectActorBehavior(actor, ...steps) {
  return _expectActorBehaviorFromIndex(actor, actor.posts.length, ...steps);
}

async function _expectActorBehaviorFromIndex(actor, postIndex, ...steps) {
  const outputs = []

  for (const step of steps) {
    const { input, inputs, output } = step;
    if ([input, inputs, output].filter(Boolean).length > 1) throw ('Cannot include more than one of input, inputs and output in the same test step.')
    if (inputs) {
      // Messages that arrive together. An actor with a mailbox takes them one after another
      // whichever way they come; on js they're received in one turn.
      if (actor.sendTogether) await actor.sendTogether(inputs);
      else for (const m of inputs) await actor.sendAsync(m);
    } else if (input) {
      await actor.sendAsync(input);
    } else if (output) {
      await _nextPost(actor, postIndex);
      const post = actor.posts[postIndex];
      expect(post).toEqual(output);
      outputs.push(post);
      postIndex++;
    }
  }

  return outputs;
}

// Posts queue: an actor's sends can trail its readiness (a send made on handling a
// reply), so an output step waits for the post rather than reading a snapshot.
// Gives up after POST_WAIT_MS, leaving the assertion to report the missing post.
const POST_WAIT_MS = 2000;

async function _nextPost(actor, index) {
  const deadline = Date.now() + POST_WAIT_MS;
  while (actor.posts.length <= index && Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 5));
    await actor.refresh?.();
  }
}
