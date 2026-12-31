// The wire host: builds an app's Brevity root to the js target and runs it beside the
// actors it uses, routing messages among them (notes/board-host-2026-11-27.md; ticket
// a-thin-node-host-for-compiled-programs).
//
// An app is the actor a path names, its root, and the folder it's in. A folder's own actor is
// its `__main__`, named by the folder. A `use` path names an actor, not its file: `./x` and
// `../x` from the file that uses it, `/x` from the app's folder. An actor
// is a `.bv` file, built here (one it uses too, each run as its own actor), or a `.mjs`
// module beside it that is an wire actor itself:
//
//   export default { document, create(binding) }   // create returns { receive(msg) }
//
// `document` is the actor's service document, as a Brevity actor's is; the compiler takes
// it as the dependency's `remotes`. Messages pass as objects, never through JSON: an
// Integer is a BigInt.
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync, writeFileSync, appendFileSync } from 'fs';
import { dirname, basename, extname, join, relative, resolve, sep } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import { _addr_split as split, _addr_join as join_ } from '../src/codegen/wire_tokens.js';
import { _bv_malformed, _bv_message_map, _bv_op_in, _bv_op_out } from '../src/codegen/javascript/runtime/wire.js';
import { document as FILE_DOCUMENT, createFiles } from './file.mjs';
import { document as DIR_DOCUMENT, createDirs } from './dir.mjs';
import { document as COMMAND_DOCUMENT, createCommand } from './command.mjs';
import { document as HTTP_DOCUMENT, createHttp } from './http.mjs';
import { compileBeams, erlangVm } from './erlang.mjs';
import { compileBinaries, rustActorOf } from './rust.mjs';
import { KEPT, fetchKept, isBuilt, keep, keyOf, toolchainOf } from './kept_builds.mjs';

// A folder's own actor: the entry when the folder is run or used, named by the folder.
const ROOT_NAME = '__main__';
const BUILD_DIR = '.wire-build';
const LOADERS = new Set(['.bv', '.mjs']);

const isDir = (p) => existsSync(p) && statSync(p).isDirectory();
const isFile = (p) => existsSync(p) && statSync(p).isFile();

// `use` paths wire answers: relative to a file, or from the app's root. Others (`"svc"`,
// `"Remote"`) are service addresses, filled from elsewhere.
const isFilePath = (p) => p.startsWith('./') || p.startsWith('../') || p.startsWith('/');

// The services wire provides itself, as a browser provides `HTML`: by a bare name, to a
// program (`use File`) and to an actor beside it (a message to `File`) alike
// (notes/file-and-dir-are-host-services-2026-11-29.md).
const HOST_SERVICES = { File: FILE_DOCUMENT, Dir: DIR_DOCUMENT, Command: COMMAND_DOCUMENT, HTTP: HTTP_DOCUMENT };

// The one actor a path names. With a language wire loads as its extension (`./factory.bv`),
// that file exactly, beside any other language's of the same name. Without one (`./factory`),
// the file of that name in a language wire loads, or a folder's \`__main__\`; two is an error.
// A folder's actor is named by the folder, never by its \`__main__\`.
export function resolveActor(path, { from, appRoot }) {
  const base = path.startsWith('/') ? join(appRoot, path.slice(1)) : resolve(from, path);
  const dir = dirname(base);
  const name = basename(base);
  if (basename(name, extname(name)) === ROOT_NAME) {
    const folder = path.slice(0, path.length - name.length).replace(/\/$/, '') || '.';
    throw new Error(`'${path}' names a folder's actor by its file: name the folder, '${folder}'`);
  }
  if (LOADERS.has(extname(name))) {
    if (!isFile(base)) throw new Error(`'${path}' names no actor: no ${name}`);
    return base;
  }
  const found = [];
  if (isDir(dir)) {
    for (const f of readdirSync(dir)) {
      if (LOADERS.has(extname(f)) && basename(f, extname(f)) === name && isFile(join(dir, f))) found.push(join(dir, f));
    }
  }
  if (isDir(base)) {
    const main = resolveFolderRoot(base);
    if (main) found.push(main);
  }
  if (found.length === 0) throw new Error(`'${path}' names no actor: no ${name}.bv or ${name}.mjs, and no folder ${name} with a ${ROOT_NAME}`);
  if (found.length > 1) throw new Error(`'${path}' names ${found.length} actors: ${found.map(f => relative(dir, f)).join(', ')}`);
  return found[0];
}

function resolveFolderRoot(folder) {
  const roots = readdirSync(folder).filter(f => LOADERS.has(extname(f)) && basename(f, extname(f)) === ROOT_NAME);
  if (roots.length > 1) throw new Error(`'${folder}' has ${roots.length} root actors: ${roots.join(', ')}`);
  return roots.length ? join(folder, roots[0]) : null;
}

// The app a CLI path names: the actor at that path, as a \`use\` path names one (a file, or a
// folder's \`__main__\`), read from \`root\`. The actor's folder is the app's: where its \`/\` paths
// start, and where its wire.json and its build are. \`path\` is the path as it was given, the
// program's name on its command line (wire/command.mjs).
export function appOf(path, { root }) {
  const at = resolve(root, path);
  if (isDir(at) && !resolveFolderRoot(at)) throw new Error(`'${relative(root, at) || '.'}' has no actor: a ${ROOT_NAME}.bv`);
  const main = resolveActor(path, { from: root, appRoot: root });
  if (extname(main) !== '.bv') throw new Error(`'${path}' is ${basename(main)}, and wire runs a .bv`);
  const dir = dirname(main);
  return { dir, main, path };
}

// A file's address in its app: its path from the app's folder, without its extension. A
// folder's \`__main__\` has the folder's.
function addressOf(app, file) {
  const parts = relative(app.dir, file).split(sep).filter(Boolean);
  parts[parts.length - 1] = basename(parts[parts.length - 1], extname(parts[parts.length - 1]));
  if (parts[parts.length - 1] === ROOT_NAME) parts.pop();
  return '/' + parts.join('/');
}

// The targets wire builds, and each one's build file, beside the others in a source's folder.
export const TARGETS = { js: 'build.mjs', rust: 'build.rs', erlang: 'build.erl' };

// What a build runs as, beside its source: js its module itself, erlang its .beam, rust its
// binary.
const binaryOf = (out, target) => (target === 'erlang' ? join(dirname(out), 'build.beam') : target === 'rust' ? join(dirname(out), 'build') : out);

// An erlang build is a module, named for its file's address, so every actor's loads in one VM.
const moduleOf = (target, fileName) => (target === 'erlang' ? { moduleName: erlangModule(fileName) } : {});
export const erlangModule = (fileName) => `bv${fileName.replace(/[^A-Za-z0-9]/g, (c) => `_${c.charCodeAt(0).toString(16)}`)}`;

const actorModules = new Map();
async function loadModule(file) {
  if (!actorModules.has(file)) {
    const mod = await import(pathToFileURL(file).href);
    const actor = mod.default;
    if (!actor || typeof actor.create !== 'function') throw new Error(`'${file}' is not an wire actor: it exports no default { create(binding) }`);
    actorModules.set(file, actor);
  }
  return actorModules.get(file);
}

// Where a source's build goes: a hidden folder beside the app's root, one folder per
// source file, a dependency's path mirrored. Beside it, `build.json`: what it was built from.
export function buildPathOf(app, file, target = 'js') {
  return join(app.dir, BUILD_DIR, `${relative(app.dir, file)}.build`, TARGETS[target]);
}

// The compiler, loaded only when a file is compiled: a launch that reuses every build doesn't.
let compiler = null;
const loadCompiler = async () => (compiler ??= await import('../index.js'));

// The compiler's own hash: its sources (\`src/\`, the js runtime among them) and \`index.js\`.
// Any change to it rebuilds every file. Hashing them takes a few ms, loading them far more.
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
let compilerHashed = null;
export function compilerHash() {
  if (compilerHashed) return compilerHashed;
  const files = [join(REPO, 'index.js')];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p); else files.push(p);
    }
  };
  walk(join(REPO, 'src'));
  const h = createHash('sha256');
  for (const f of files.sort()) h.update(`${relative(REPO, f)}\0`).update(readFileSync(f)).update('\0');
  return (compilerHashed = h.digest('hex'));
}

const hashOf = (text) => createHash('sha256').update(text).digest('hex');
const readRecord = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

// Builds the app's root to js, with each actor it uses resolved: a `.mjs` actor's
// document is the dependency's type; a `.bv` actor is built as the root is, and its interface
// is. Returns the root's build and every actor it uses, near or far, each once, an actor
// before the ones that use it; `compiled`, the files this build compiled; `built`, those whose
// binary (erlang's, rust's) it built, neither beside it nor kept (wire/kept_builds.mjs). A file
// whose source, compiler and the interfaces it uses are those of its last build reuses that
// build. `compiler`: the compiler's hash (\`compilerHash()\`, or a test's stand-in);
// `toolchain`, what else a binary is built from (`toolchainOf(target)`, or a stand-in); `kept`,
// where binaries are kept.
export async function build(app, { compiler = compilerHash(), target = 'js', toolchain, kept = KEPT } = {}) {
  if (!Object.hasOwn(TARGETS, target)) throw new Error(`'${target}' is no target wire builds: ${Object.keys(TARGETS).join(', ')}`);
  const deps = [];
  const compiled = [];
  const binaries = [];
  if (target !== 'js') toolchain ??= toolchainOf(target);
  const root = await buildFile(app, app.main, new Map(), deps, [], { compiler, compiled, target, binaries, toolchain, kept });
  const done = ([, binary, file, key]) => keep(kept, key, binary, file);
  if (target === 'erlang') compileBeams(binaries, done);
  if (target === 'rust') compileBinaries(binaries, join(app.dir, BUILD_DIR, 'rust'), done);
  return { ...root, deps, compiled, built: binaries.map(([, , file]) => file) };
}

// One `.bv` file built to js: its build, after each `.bv` it uses (`built`, by file), each
// actor it uses added to `deps`. `using`: the files whose builds wait on this one.
async function buildFile(app, file, built, deps, using, run) {
  if (built.has(file)) return built.get(file);
  if (using.includes(file)) throw new Error(`'${relative(app.dir, file)}' uses itself: ${[...using, file].map(f => relative(app.dir, f)).join(' uses ')}`);
  const source = readFileSync(file, 'utf8');
  const out = buildPathOf(app, file, run.target);
  const recordFile = `${out}.json`;
  const sourceHash = hashOf(source);
  // Its uses are its source's: with the same source, the last build's list stands.
  const last = readRecord(recordFile);
  const sameSource = last && last.source === sourceHash && last.compiler === run.compiler && existsSync(out);
  const uses = sameSource ? last.uses : (await loadCompiler()).extract(source).ast.dependencies.map(d => ({ path: d.path, interface: !!d.interface }));
  const remotes = [];
  for (const d of uses) {
    if (d.path && Object.hasOwn(HOST_SERVICES, d.path)) {
      if (!d.interface) remotes.push({ path: d.path, service: HOST_SERVICES[d.path] });
      continue;
    }
    if (!d.path || !isFilePath(d.path)) continue;
    const dep = resolveActor(d.path, { from: dirname(file), appRoot: app.dir });
    let service;
    if (extname(dep) === '.mjs') service = (await loadModule(dep)).document;
    else service = (await buildFile(app, dep, built, deps, [...using, file], run)).service;
    if (!d.interface) remotes.push({ path: d.path, service });
    if (!deps.some(x => x.file === dep)) {
      const b = built.get(dep);
      deps.push({ path: d.path, file: dep, ...(extname(dep) === '.bv' ? { out: b.out, ...(b.binary && { binary: b.binary }) } : {}) });
    }
  }
  const fileName = addressOf(app, file);
  // What its build is made from: its source, the compiler, its address and the interfaces it uses.
  const key = hashOf(wire([sourceHash, run.compiler, fileName, remotes]));
  let warnings, service;
  if (sameSource && last.key === key) {
    ({ warnings, service } = last);
  } else {
    const { extract, compile } = await loadCompiler();
    warnings = [];
    let iface, code;
    // A compile error names the file it's in.
    try {
      let ast;
      ({ ast, interface: iface } = extract(source, { remotes }));
      code = compile(ast, { target: run.target, remotes, fileName, warnings, ...moduleOf(run.target, fileName) });
    } catch (error) {
      error.message = `${relative(app.dir, file)}: ${error.message}`;
      throw error;
    }
    service = iface?.service;
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, code);
    writeFileSync(recordFile, wire({ source: sourceHash, compiler: run.compiler, key, uses, warnings, service }));
    run.compiled.push(file);
  }
  // An erlang build is loaded as its .beam, a rust one run as its binary: each made here, unless
  // the one there or one kept is built from this code and toolchain (wire/kept_builds.mjs). A
  // compiler change that generates the same code builds no binary.
  if (run.target !== 'js') {
    const binary = binaryOf(out, run.target);
    const binaryKey = keyOf(out, run.target, run.toolchain);
    if (!isBuilt(binary, binaryKey) && !fetchKept(run.kept, binaryKey, binary)) run.binaries.push([out, binary, file, binaryKey]);
  }
  // What compiled but is likely a mistake, each time it's built or reused. A warning never fails the build.
  for (const w of warnings) process.stderr.write(`warning: ${w.message} (${relative(app.dir, file)}${w.line === undefined ? '' : `:${w.line}`})\n`);
  const result = { file, out, ...(run.target !== 'js' && { binary: binaryOf(out, run.target) }), warnings, service };
  built.set(file, result);
  return result;
}

// The timers the actors see (the real ones, or stand-ins a test ticks by hand).
const REAL_TIMERS = {
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (t) => clearInterval(t),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (t) => clearTimeout(t),
  now: () => Date.now(),
};

// A fault's entry in a log: one JSON object to a line, when, where (the actor, the op and the
// message that raised it, as the wire has it, or \`crash\` for the process), why, and the stack.
const wire = (v) => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x.toString() : typeof x === 'function' ? undefined : x));
export function recordFault(path, { actor = null, op = null, message = null, error, crash = false }) {
  const entry = {
    time: new Date().toISOString(),
    ...(crash ? { crash: true } : { actor, op, message: message && JSON.parse(wire(_bv_op_out(message))) }),
    // A thrown value that isn't an Error is a call's \`ex\` (\`{ op: why }\`): it names the call that failed.
    reason: error?.bvEx ?? error?.message ?? (error !== null && typeof error === 'object' ? wire(error) : String(error)),
    stack: error?.stack ?? null,
  };
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, `${wire(entry)}\n`);
}

// Runs apps in one host: each app's root, and one instance of each actor any of them
// uses, shared. The host loads each root, and its body runs; any other actor comes into
// existence with the first message sent to it (notes/a-file-actor-exists-from-its-first-message-2026-12-02.md).
// A message goes to the actor its `to` names, read from where its sender is; one to no actor
// here goes to `external`, a call with its sender's address as `fr`. `process`, `timers` and `spawn` (Node's spawnSync) are what the
// actors see as the process, its timers and its way to run a command (the real ones, or
// stand-ins in tests); `args`, the arguments of its command line, and `cwd`, the folder it was run
// from, which `Command` answers; `fetch`, the way `HTTP` reads a URL. `faults`, a log the app names
// (`wire run --faults <path>`): each fault an actor hands the host is appended to it. `trace`,
// for measuring (kanban/profile-bv.mjs): its `message(fromFile, msg)` hears each message as
// it's routed, and its `read(path)` each file File reads from disk.
export async function start(apps, { process: proc = globalThis.process, timers = REAL_TIMERS, spawn = spawnSync, args = [], cwd = globalThis.process.cwd(), fetch = globalThis.fetch, external = () => {}, faults = null, trace = null, target = 'js' } = {}) {
  // Every actor the apps use, by file: how to make it. Built at launch, made on demand.
  const known = new Map();    // file → { app, dir, load: () => Promise<Actor> }
  // The actors that exist, by file. `ready` settles once its body has run.
  const actors = new Map();   // file → { actor, app, dir, ready, done }
  // Replies awaited by `send`, by the address they answer and the id.
  const awaited = new Map();
  const outside = (msg) => {
    const key = `${msg.to}\u0000${msg.id}`;
    if (msg.op === undefined && awaited.has(key)) {
      awaited.get(key)(msg);
      awaited.delete(key);
      return;
    }
    external(msg);
  };
  // The host's File: replies and pushes go to the actors that asked, by their file.
  const files = createFiles({
    post: (msg) => route('File', msg),
    onRead: trace?.read,
  });
  // Its Dir, whose entries are File's representatives.
  const dirs = createDirs({
    post: (msg) => route('Dir', msg),
    files,
  });
  // Its Command: the command line, the same for the whole run.
  const command = createCommand({
    post: (msg) => route('Command', msg),
    args,
    cwd,
    programOf: (file) => actors.get(file)?.app.path ?? '',
  });
  // Its HTTP: a URL read, its body replied once it's answered.
  const http = createHttp({ post: (msg) => route('HTTP', msg), fetch });
  // The host's services, by the name a program uses (HOST_SERVICES).
  const services = { File: files, Dir: dirs, Command: command, HTTP: http };
  // A sender's \`fr\` names a scope of its own (\`:g\`, \`:Box:1:get\`) relative to it: on the
  // way out it goes under the sender's file, so a reply to it comes back there.
  const fromOf = (fromFile, msg) => {
    const f = msg.fr;
    if (f === undefined || f === null || f === ':') return fromFile;
    if (typeof f === 'string' && f.startsWith(':')) return join_([fromFile, ...split(f).slice(1)]);
    return f;
  };
  // A call leaving the host goes with its sender's address, as one delivered here does, so a peer
  // outside can answer it. A reply goes as it is: its \`id\` answers.
  const leave = (fromFile, msg) => outside(msg.op !== undefined && actors.has(fromFile) ? { ...msg, fr: fromOf(fromFile, msg) } : msg);
  const route = (fromFile, msg) => {
    trace?.message?.(fromFile, msg);
    // A reply settles the request its sender held.
    if (msg.op === undefined && msg.id !== undefined) actors.get(fromFile)?.held.delete(`${msg.to}\u0000${msg.id}`);
    const to = msg.to;
    if (typeof to !== 'string' || to === '') return leave(fromFile, msg);
    // A reply names its sender's file as it was given: `fr`.
    if (known.has(to)) return deliver(to, fromFile, msg, []);
    let head, rest;
    try { [head, ...rest] = split(to); } catch { return leave(fromFile, msg); }
    if (Object.hasOwn(services, head) && actors.has(fromFile)) {
      // A host service always exists: \`use!\` of one does nothing.
      if (msg.op === '$use') return;
      // A service holds a call as a program does (_bv_op_in): \`[args, name]\`.
      const held = _bv_op_in(msg);
      if (held.refused) {
        if (msg.id !== undefined) route(head, { id: msg.id, ex: { [held.refused.key]: held.refused.code }, to: fromOf(fromFile, msg), fr: msg.to });
        return undefined;
      }
      const next = { ...held, fr: fromOf(fromFile, msg) };
      const service = services[head];
      // A one-slot tuple in brackets is refused, as a program refuses it.
      if (_bv_malformed(held)) {
        const op = Array.isArray(held.op) ? held.op[held.op.length - 1] : held.op;
        if (msg.id !== undefined && typeof op === 'string') route(head, { id: msg.id, ex: { [op]: 'bad_op' }, to: fromOf(fromFile, msg), fr: msg.to });
        return undefined;
      }
      return queueMicrotask(() => service.receive(next, fromFile, rest));
    }
    // A reply to a scope of an actor here (\`<file>:waiting\`): that actor, the rest under it.
    if (known.has(head)) return deliver(head, fromFile, msg, rest);
    if (typeof head !== 'string' || !isFilePath(head)) return leave(fromFile, msg);
    const sender = actors.get(fromFile);
    let file;
    try { file = resolveActor(head, { from: sender.dir, appRoot: sender.app.dir }); } catch { return leave(fromFile, msg); }
    if (!known.has(file)) return leave(fromFile, msg);
    return deliver(file, fromFile, msg, rest);
  };
  // The actor of a file, made if it doesn't exist yet: its body runs, then `ready` settles.
  // A body that fails is its actor's alone: `failed`, and what waits on it is answered (deliver).
  const exist = (file) => {
    if (!actors.has(file)) {
      const { app, dir, load } = known.get(file);
      // held: the requests delivered to it and not yet answered, by where the answer goes and id.
      const entry = { app, dir, actor: null, done: false, failed: false, held: new Map() };
      actors.set(file, entry);
      entry.ready = (async () => {
        const Actor = await load();
        const actor = await Actor.create(bindingOf(file));
        entry.actor ??= actor;
        entry.done = true;
      })().catch((error) => {
        // An app's root runs its body as the host starts: nothing waits on it but the start, which fails.
        if (apps.some((app) => app.main === file)) throw error;
        fault(file, { op: null, message: null, error });
        ended(file);
      });
    }
    return actors.get(file).ready;
  };
  // An address in a value is relative to the actor holding it (notes/functions-as-values-2026-11-27.md),
  // so one crossing from one of the app's actors to another is written as the receiver sees it:
  // the sender's own (\`#<:~g>\`) under the sender's address, the receiver's own under none.
  // A function of the sender's own, sent while its body runs, is noted (\`fnOut\`): a call at it is
  // admitted before the body ends (\`deliver\`).
  const across = (fromFile, file, msg) => (!actors.has(fromFile) || fromFile === file ? msg : _bv_message_map(msg, (v, t) => {
    if (typeof v !== 'string' || !v.startsWith('#<') || t === 'Text') return v;
    if (v.startsWith('#<:')) {
      const sender = actors.get(fromFile);
      if (!sender.done && Array.isArray(t) && t[0] === '%f') (sender.fnOut ??= new Set()).add(`:${v.slice(3, -1)}`);
      return `#<${fromFile}${v.slice(2)}`;
    }
    if (v.startsWith(`#<${file}:`)) return `#<${v.slice(2 + file.length)}`;
    return v;
  }));
  const calledBack = (entry, msg) => {
    // Its op's name, from any form the wire writes it in (\`{ "~g": 3 }\`).
    const { op } = _bv_op_in(msg);
    const name = Array.isArray(op) ? op[op.length - 1] : op;
    return entry.fnOut?.has(msg.to) && typeof name === 'string' && msg.to.split(':').pop() === name;
  };
  // An actor that ends while running (a body that failed after it first waited) is failed: each
  // request it held is answered, as one sent it later is.
  const ended = (file) => {
    const entry = actors.get(file);
    if (!entry || entry.failed) return;
    entry.failed = true;
    const held = [...entry.held.values()];
    entry.held.clear();
    for (const msg of held) refuseFailed(file, msg);
  };
  // A request's op name, as the wire has it (`f`, `{ f: … }`, `[args, f]`).
  const opName = (msg) => (typeof msg.op === 'string' ? msg.op : Array.isArray(msg.op) ? msg.op[msg.op.length - 1] : Object.keys(msg.op ?? {})[0]);
  // A request to an actor whose body failed is answered its op's `error`, as a handler's failure is.
  const refuseFailed = (file, msg) => {
    if (msg.op === undefined || msg.id === undefined) return;
    route(file, { id: msg.id, ex: { [opName(msg) ?? 'op']: 'error' }, to: msg.fr });
  };
  const deliver = (file, fromFile, msg, rest) => {
    // \`use!\`'s \`$use\` brings the actor into existence, if it isn't, and is delivered to no one.
    if (msg.op === '$use') return queueMicrotask(() => { exist(file); });
    const next = { ...across(fromFile, file, msg), fr: fromOf(fromFile, msg) };
    // What's left of the address is relative to the actor it reaches: `:every`.
    if (rest.length) next.to = join_([null, ...rest]); else delete next.to;
    // Every delivery waits a turn, as a message does. A message waits for its actor's body to
    // run; a reply to what the body asked reaches it while it runs, and so does a call at a
    // function the body passed out, which is causally inside the body's own call.
    queueMicrotask(() => {
      const ready = exist(file);
      const entry = actors.get(file);
      if (entry.failed) return refuseFailed(file, next);
      // Held until it's answered: if the actor fails first, it's answered for it (ended).
      // A quiet one (`f.`, `$set.`) is never answered, so never held.
      if (next.op !== undefined && next.id !== undefined && !String(opName(next)).endsWith('.')) entry.held.set(`${next.fr}\u0000${next.id}`, next);
      if (entry.done || (entry.actor && (next.op === undefined || calledBack(entry, next)))) return entry.actor.receive(next);
      ready.then(() => { if (!entry.failed) entry.actor.receive(next); });
    });
  };
  // A handler's exception, which its caller gets as \`ex\`: kept in the app's fault log, if it
  // names one (notes/board-faults-2026-12-02.md).
  const fault = (file, { op, message, error }) => {
    if (faults) recordFault(faults, { actor: relative(actors.get(file)?.app.dir ?? dirname(file), file), op, message, error });
  };
  // `created` hands us the actor before its construction runs, so a reply to what it
  // asks while it's built (a File it makes at file level) reaches it.
  const bindingOf = (file) => ({ post: (msg) => route(file, msg), fault: (f) => fault(file, f), process: proc, timers, spawn, created: (actor) => { actors.get(file).actor = actor; }, exited: () => ended(file) });
  // A `.bv` actor runs its build (a fresh import, one per host); an `.mjs` one is an wire actor itself.
  // An `.mjs` actor takes its messages as they are, a one-slot tuple its value. An erlang one runs
  // in its app's VM, as its module (named for its address in the app, a name two apps may share); a
  // rust one as a process of its own.
  const vms = new Map();
  const vmOf = (app) => {
    if (!vms.has(app.dir)) vms.set(app.dir, erlangVm(join(app.dir, BUILD_DIR, 'erlang')));
    return vms.get(app.dir);
  };
  const procs = [];
  // The `.mjs` actors made here that hold something past their messages (an interval, a
  // watch): each ends it in its \`close\`, as the host closes.
  const closers = [];
  const ownActor = (Actor) => ({ create: async (binding) => {
    const actor = await Actor.create(binding);
    if (typeof actor?.close === 'function') closers.push(actor);
    return actor;
  } });
  const loader = (app, file, built) => (!built ? async () => ownActor(await loadModule(file))
    : target === 'erlang' ? async () => vmOf(app).actorOf(erlangModule(addressOf(app, file)), built.binary)
    : target === 'rust' ? async () => { const a = rustActorOf(built.binary); procs.push(a); return a; }
    : async () => (await import(`${pathToFileURL(built.out).href}?v=${Date.now()}${Math.random()}`)).default);

  const roots = [];
  for (const app of apps) {
    const built = await build(app, { target });
    for (const dep of built.deps) {
      if (!known.has(dep.file)) known.set(dep.file, { app, dir: dirname(dep.file), load: loader(app, dep.file, dep.out && dep) });
    }
    known.set(app.main, { app, dir: dirname(app.main), load: loader(app, app.main, built) });
    await exist(app.main);
    roots.push(app.main);
  }
  return {
    roots,
    // Stops watching the files any actor here subscribed to, ends what each `.mjs` actor holds
    // (its \`close\`: a clock's intervals), and ends the actors that run as processes of their
    // own (rust's) and each app's erlang VM. Settles once those have exited.
    close() {
      files.close();
      dirs.close();
      return Promise.all([...closers.map((a) => a.close()), ...[...vms.values()].map((vm) => vm.close()), ...procs.map((p) => p.close())]).then(() => {});
    },
    // A message from outside, sent within an app: to its root, or to an address of the host
    // its \`to\` names (\`Dir:1\`, \`File:2:read\`), read from the root as the root's own messages
    // are. Resolves with its first reply, to \`fr\`; later ones (a subscription's) go to
    // \`external\`.
    send(rootFile, msg) {
      const reply = new Promise((resolve) => awaited.set(`${msg.fr}\u0000${msg.id}`, resolve));
      const toRoot = typeof msg.to !== 'string' || msg.to.startsWith(':');
      queueMicrotask(() => (toRoot ? actors.get(rootFile).actor.receive(msg) : route(rootFile, msg)));
      return reply;
    },
  };
}
