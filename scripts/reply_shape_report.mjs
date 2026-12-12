#!/usr/bin/env node
// The reply-shape matrix, built and run on every target (notes/typed-tree-2026-12-09.md, decision
// 9): each row's result per target, pass or what it did against what's written, and a summary of
// the rows passing per target and the failures grouped by cause. A measurement, not a gate: it
// exits 0 either way, and nothing in it skips a row. When every row passes on every target, the
// matrix becomes a test in the suite.
//
//   npm run report:shapes -- [target…] [--json <file>] [--against <file>] [--all]
//
// Targets: js, erlang, rust, browser (all, by default). `--json` saves each row's result;
// `--against` a saved run, to list the rows that went worse or better since. `--all` prints the
// passing rows too.
//
// Like a review's probe, it builds and sends messages through each target's runner, without jest
// or the test lock, in workspaces of its own (`erlang/wshapes`, `rust/wshapes`).

import { readdirSync, existsSync, writeFileSync, readFileSync, rmSync } from 'fs';
import { createHash } from 'crypto';
import { execFileSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { extract, compile } from '../index.js';
import { READS, HARVESTED, PROGRAMS, ANY, shapes, source, actorSource, runner, wanted, wireMessage } from '../__tests__/types/reply_shapes.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKER = 'shapes';
const REPLY_MS = 10000;

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i < 0 ? null : argv.splice(i, 2)[1]; };
const jsonOut = opt('--json');
const against = opt('--against');
const all = argv.includes('--all') ? (argv.splice(argv.indexOf('--all'), 1), true) : false;
const targets = argv.length ? argv : ['js', 'erlang', 'rust', 'browser'];

// Every row: each shape of every read, sent its runner; each shape sent its args on the wire (`of`
// the shape, built with it); then each program.
const SHAPES = shapes([...READS, ...HARVESTED]).map(s => ({ ...s, key: `${s.read.name} | ${s.form.name} | ${s.place.name}` }));
const ROWS = [
  ...SHAPES.flatMap(s => [s, ...(s.wire ? [{ ...s, of: s, key: `${s.key} | on the wire` }] : [])]),
  ...PROGRAMS.map(p => ({ program: p, key: `program: ${p.name}` })),
];

async function descriptor(name) {
  for (const entry of readdirSync(join(ROOT, 'src', 'codegen'), { withFileTypes: true })) {
    const index = join(ROOT, 'src', 'codegen', entry.name, 'index.js');
    if (!entry.isDirectory() || !existsSync(index)) continue;
    const mod = (await import(index)).default;
    if (mod?.name === name) return mod;
  }
  throw new Error(`No codegen target '${name}'`);
}

// A rust workspace starts as a clone of a test worker's, which holds the compiled dependencies.
function rustWorkspace() {
  const dir = join(ROOT, 'rust', `w${WORKER}`);
  const from = join(ROOT, 'rust', 'w1');
  if (!existsSync(dir) && existsSync(from)) execFileSync('cp', ['-cR', from, dir]);
}

// A reply's match: exact, but `ANY` matches whatever stands in its place.
function matches(got, want) {
  if (want === ANY) return got !== undefined;
  if (Array.isArray(want)) return Array.isArray(got) && got.length === want.length && want.every((w, i) => matches(got[i], w));
  if (want && typeof want === 'object') {
    return got && typeof got === 'object' && !Array.isArray(got)
      && Object.keys(got).length === Object.keys(want).length && Object.keys(want).every(k => matches(got[k], want[k]));
  }
  return got === want;
}
const show = (v) => JSON.stringify(v, (_, x) => (x === ANY ? '<any>' : typeof x === 'bigint' ? `${x}n` : x));
// What an error says, in a line: a build's first `error` line (cargo's, erlc's) when it has one.
function firstLine(err) {
  const text = String(err?.message ?? err).split('\n');
  // A compiler's `file:line[:col]: message` (erlang's has no space before the column) shows its
  // message alone: the file is the report's own.
  const loc = /^\s*[^:\s]+:\d+:( ?\d+:)? /;
  const line = text.find(l => /^\s*error/.test(l) || loc.test(l)) ?? text.find(l => l.trim()) ?? String(err);
  return line.replace(loc, '').trim();
}

async function withTimeout(promise, ms) {
  let timer;
  const out = await Promise.race([promise, new Promise(r => { timer = setTimeout(() => r(TIMEOUT), ms); })]);
  clearTimeout(timer);
  return out;
}
const TIMEOUT = Symbol('timeout');

// The reply a message (its `op`, its `ty`) gets: its post, or why there's none.
async function ask(actor, message, id) {
  const from = actor.posts.length;
  const sent = await withTimeout(actor.sendAsync({ id, ...message, from: 'c' }).then(() => null, (err) => err), REPLY_MS);
  if (sent === TIMEOUT) return { why: 'no reply', fatal: true };
  if (sent) return { why: `send failed: ${firstLine(sent)}`, fatal: true };
  const deadline = Date.now() + REPLY_MS;
  while (!actor.posts.slice(from).some(p => p.id === id) && Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 5));
    await actor.refresh?.();
  }
  const post = actor.posts.slice(from).find(p => p.id === id);
  return post ? { post } : { why: 'no reply', fatal: true };
}

function judge(post, want) {
  if (post.ex !== undefined) return `raised ${show(post.ex)}`;
  if (matches(post.re, want.re) && matches(post.ty, want.ty)) return null;
  return `replied re ${show(post.re)} ty ${show(post.ty)}, wants re ${show(want.re)} ty ${show(want.ty)}`;
}

async function runTarget(name) {
  const { runner: run } = await descriptor(name);
  if (name === 'rust') rustWorkspace();
  const target = await live(run, name);
  const results = new Map();
  const fail = (row, why) => results.set(row.key, { ok: false, why });
  const compiles = (src) => { const { ast } = extract(src); compile(ast, { target: name === 'browser' ? 'js' : name }); };

  // Compiled: a refused shape refuses with its error; the rest compile.
  const built = [];
  for (const row of SHAPES) {
    let err = null;
    try { compiles(source(row.read, row.form, row.place)); } catch (e) { err = e; }
    if (row.refused) {
      if (err && String(err.message).includes(row.refused.error)) results.set(row.key, { ok: true });
      else fail(row, err ? `refused with ${firstLine(err)}, wants ${row.refused.error}` : `compiles, wants refused: ${row.refused.error}`);
    } else if (err) fail(row, `doesn't compile: ${firstLine(err)}`);
    else built.push(row);
  }

  // Built and run, one actor a place; a build that fails names the shapes it fails in.
  const places = [...new Set(built.map(r => r.place))];
  for (const place of places) {
    const rows = built.filter(r => r.place === place).map((r, i) => ({ ...r, id: `f_${i}` }));
    await target.fresh();
    await buildAndRun(target, place, rows, results);
  }
  await target.fresh();
  for (const row of ROWS.filter(r => r.program)) {
    try { compiles(row.program.source); } catch (e) { fail(row, `doesn't compile: ${firstLine(e)}`); continue; }
    let actor;
    try { actor = await target.create(row.program.source); } catch (e) { fail(row, `doesn't build: ${firstLine(e)}`); target.release(); continue; }
    const got = await ask(actor, { op: row.program.source.match(/@(probe[!.]?) =/)[1] }, '1');
    const why = got.post ? judge(got.post, row.program) : target.dead() ? `${name}'s VM died` : got.why;
    results.set(row.key, why ? { ok: false, why } : { ok: true });
    if (got.fatal) await target.fresh();
    target.release();
  }
  target.ctx.teardown?.();
  // A shape that never ran (refused, or not built) fails on the wire as it did.
  for (const row of ROWS.filter(r => r.of && !results.has(r.key))) results.set(row.key, results.get(row.of.key));
  return results;
}

// A target's runner, set up again when its VM (erlang's) has died, so a shape that kills it takes
// no other row with it; and afresh for each place, after a shape that hangs, and for the programs,
// so the modules built into one VM never pile up (they're never unloaded).
async function live(run, name) {
  const setup = async () => {
    const ctx = await run.setup({ workerId: WORKER, baseDir: ROOT, extract, compile, spawnTimeoutMs: 60000 });
    ctx.vm?.stdin.on('error', () => {});
    return ctx;
  };
  const target = {
    name,
    ctx: await setup(),
    // Rust binaries this run built, deleted once their actor is done (flush).
    built: [],
    dead: () => Boolean(target.ctx.vm && (target.ctx.vm.exitCode !== null || target.ctx.vm.signalCode)),
    async create(src) {
      if (target.dead()) target.ctx = await setup();
      if (name === 'rust') target.built.push(rustBinary(src));
      return run.createActor(target.ctx, src);
    },
    async fresh() {
      if (!target.ctx.vm) { target.stop(); return; }
      target.ctx.teardown?.();
      target.ctx = await setup();
    },
    // The actors built so far, ended where each is a process of its own (rust's): one is alive
    // at a time.
    stop() {
      if (!target.ctx.vm) target.ctx.teardown?.();
    },
    // Done with what's built: its processes ended and its binaries flushed.
    release() {
      target.stop();
      for (const bin of target.built.splice(0)) flush(bin);
    },
  };
  return target;
}

// The rust binary a source builds, as the runner's cache names it (__tests__/rust-cache.js).
const RUST_CACHE = join(ROOT, 'rust', 'cache');
const rustCode = (src) => compile(extract(src).ast, { target: 'rust' });
const rustBinary = (src) => join(RUST_CACHE, createHash('sha256').update(rustCode(src)).digest('hex').slice(0, 16));
// A binary this report built, deleted: one a test built (its meta names its test file) is kept.
function flush(bin) {
  if (!existsSync(`${bin}.meta`)) return;
  try { if (JSON.parse(readFileSync(`${bin}.meta`, 'utf8')).testFile) return; } catch { return; }
  rmSync(bin, { force: true });
  rmSync(`${bin}.meta`, { force: true });
}

// The shapes a failed build's errors are in, by the lines they name in the generated code: each
// shape's code starts where its id (\`f_N\`, its runner \`r_N\`) is first named, and what follows is
// its own until the next. An error before any shape's (the shared declarations) is everyone's: null.
function brokenShapes(target, src, rows, err) {
  const text = String(err?.stderr ?? '') + String(err?.message ?? err);
  let code, lines;
  if (target.name === 'rust') {
    code = rustCode(src);
    // Each error's lines; a warning's are not one.
    lines = [];
    let kind = null;
    for (const l of text.split('\n')) {
      const head = /^(error|warning)\b/.exec(l);
      if (head) kind = head[1];
      const at = /-->\s*src\/main\.rs:(\d+):/.exec(l);
      if (at && kind === 'error') lines.push(Number(at[1]));
    }
  } else {
    const file = /Compile failed: (\S+\.erl)/.exec(text)?.[1];
    if (!file || !existsSync(file)) return null;
    code = readFileSync(file, 'utf8');
    lines = [...text.matchAll(/\.erl:(\d+):/g)].map(m => Number(m[1]));
  }
  if (lines.length === 0) return null;
  const owner = [];
  let at = null;
  const ids = new Set(rows.map(r => r.id));
  for (const [i, l] of code.split('\n').entries()) {
    for (const m of l.matchAll(/\b[fr]_(\d+)\b/g)) if (ids.has(`f_${m[1]}`)) { at = `f_${m[1]}`; break; }
    owner[i + 1] = at;
  }
  const broken = new Set();
  for (const l of lines) { if (!owner[l]) return null; broken.add(owner[l]); }
  return rows.filter(r => broken.has(r.id));
}

// A place built and run: one actor of its shapes. A build that fails names the shapes its errors
// are in, by their lines; they're built apart, and the place builds again without them. A build
// whose errors can't all be placed (an error in the code the shapes share), or that names every
// shape in it, is halved, each half built alone. A shape fails only on a build of its own: an
// error's line can fall in one shape's code and be another's.
async function buildAndRun(target, place, rows, results) {
  let actor;
  for (;;) {
    if (rows.length === 0) return;
    const src = actorSource(place, rows);
    try { actor = await target.create(src); break; } catch (e) {
      const broken = target.name === 'rust' || target.name === 'erlang' ? brokenShapes(target, src, rows, e) : null;
      target.release();
      const why = `doesn't build: ${firstLine(e)}`;
      if (rows.length === 1) { results.set(rows[0].key, { ok: false, why }); return; }
      if (!broken || broken.length === 0 || broken.length === rows.length) {
        const half = Math.ceil(rows.length / 2);
        await buildAndRun(target, place, rows.slice(0, half), results);
        await buildAndRun(target, place, rows.slice(half), results);
        return;
      }
      await buildAndRun(target, place, broken, results);
      rows = rows.filter(r => !broken.includes(r));
    }
  }
  const src = actorSource(place, rows);
  // Each shape's sends: its runner, then its args on the wire.
  const sends = rows.flatMap(row => [
    { key: row.key, row, message: { op: runner(row.id) } },
    ...(row.wire ? [{ key: `${row.key} | on the wire`, row, message: wireMessage(row.read, row.id) }] : []),
  ]);
  for (const [i, send] of sends.entries()) {
    const got = await ask(actor, send.message, String(i + 1));
    const why = got.post ? judge(got.post, wanted(send.row)) : target.dead() ? 'its VM died' : got.why;
    results.set(send.key, why ? { ok: false, why } : { ok: true });
    // A send that hangs or kills the actor takes no other with it: the rest go to a new one.
    if (got.fatal && i + 1 < sends.length) {
      await target.fresh();
      try { actor = await target.create(src); } catch (e) {
        for (const rest of sends.slice(i + 1)) results.set(rest.key, { ok: false, why: `doesn't rebuild: ${firstLine(e)}` });
        target.release();
        return;
      }
    }
  }
  target.release();
}

// A failure's cause: what it says, with the shape's own names and values left out.
const cause = (why) => why
  .replace(/^replied .*/, 'replied wrong')
  .replace(/\b[fr]_\d+\b/g, 'f_N')
  .replace(/\d+/g, 'N');

const report = {};
for (const name of targets) {
  const started = Date.now();
  const results = await runTarget(name);
  report[name] = Object.fromEntries(results);
  const rows = ROWS.filter(r => results.has(r.key));
  console.log(`\n## ${name}\n`);
  for (const row of rows) {
    const r = results.get(row.key);
    if (r.ok && !all) continue;
    console.log(`${r.ok ? 'pass' : 'FAIL'}  ${row.key}${r.ok ? '' : `\n      ${r.why}`}`);
  }
  const failed = rows.filter(r => !results.get(r.key).ok);
  console.log(`\n${name}: ${rows.length - failed.length} of ${rows.length} rows pass (${Math.round((Date.now() - started) / 1000)} s)`);
  const groups = new Map();
  for (const row of failed) {
    const c = cause(results.get(row.key).why);
    groups.set(c, [...(groups.get(c) ?? []), row]);
  }
  for (const [c, members] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
    const reads = [...new Set(members.map(m => m.read?.name ?? m.key))];
    console.log(`  ${String(members.length).padStart(4)}  ${c}\n        ${reads.slice(0, 6).join('; ')}${reads.length > 6 ? `; and ${reads.length - 6} more` : ''}`);
  }
}

console.log('\n## Summary\n');
for (const name of targets) {
  const rs = Object.values(report[name]);
  console.log(`${name.padEnd(8)} ${rs.filter(r => r.ok).length} of ${rs.length} pass`);
}

if (against) {
  const before = JSON.parse(readFileSync(against, 'utf8'));
  console.log(`\n## Against ${against}\n`);
  for (const name of targets) {
    for (const [key, r] of Object.entries(report[name])) {
      const was = before[name]?.[key];
      if (was && was.ok && !r.ok) console.log(`worse   ${name}  ${key}\n        ${r.why}`);
      if (was && !was.ok && r.ok) console.log(`better  ${name}  ${key}`);
    }
  }
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 1));
process.exit(0);
