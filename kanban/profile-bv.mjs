#!/usr/bin/env node
// Measures the bv board (kanban/bv) over a copy of this checkout's .kanban, on a stand-in
// terminal. First the time to its first paint and until it's quiet, with the messages it sent
// and the files it read. Then each kind of key (a cursor move, a column move, a grab, a carry and
// a drop), each pressed `--keys` times or once: its time to paint (median, 90th percentile and
// slowest), the board's CPU time, the bytes it wrote to the terminal, and its messages, with the
// most frequent. Then the CPU of the keys, by kind of work and by function. The copy has no git,
// so the board's sync does nothing.
//
//   node kanban/profile-bv.mjs [--target <t>] [--load <n>] [--keys <n>] [--top <n>] [<.kanban>]
//
//   --target <t> the language the board's actors are built in: js (default), erlang or rust
//                (plover/README.md). Built first, timed apart from the first paint. On erlang
//                and rust the CPU and its profile are the host's alone: the actors run in
//                processes of their own.
//   --load <n>   n busy processes beside the board, as a test run's workers are (default 0)
//   --keys <n>   cursor presses to time; column moves are a fifth of them (default 20)
//   --top <n>    functions to list by CPU (default 15)
//
// Its numbers are this machine's and this board's: compare runs, not boards. Run under the
// same load to compare; the time to paint excludes the terminal's own drawing of the bytes.
import { EventEmitter } from 'events';
import { cpSync, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import { spawn } from 'child_process';
import { cpus, tmpdir } from 'os';
import { dirname, join, relative } from 'path';
import { fileURLToPath } from 'url';
import { Session } from 'inspector/promises';
import { appOf, build, start, TARGETS } from '../plover/host.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const target = (() => {
  const at = args.indexOf('--target');
  if (at < 0) return 'js';
  const t = args[at + 1];
  if (!Object.hasOwn(TARGETS, t)) {
    console.error(`profile-bv: --target takes one of ${Object.keys(TARGETS).join(', ')}`);
    process.exit(2);
  }
  args.splice(at, 2);
  return t;
})();
const option = (name, fallback) => {
  const at = args.indexOf(name);
  if (at < 0) return fallback;
  const n = Number(args[at + 1]);
  if (!Number.isInteger(n) || n < 0) {
    console.error(`profile-bv: ${name} takes a whole number`);
    process.exit(2);
  }
  args.splice(at, 2);
  return n;
};
const load = option('--load', 0);
const presses = option('--keys', 20);
const top = option('--top', 15);
const kanban = args[0] ?? join(repo, '.kanban');
if (!existsSync(join(kanban, 'tickets'))) {
  console.error(`profile-bv: no tickets in ${kanban}: name a .kanban to measure over`);
  process.exit(1);
}
const root = mkdtempSync(join(tmpdir(), 'profile-bv-'));
const app = join(root, 'kanban', 'bv');
mkdirSync(app, { recursive: true });
cpSync(join(repo, 'kanban', 'bv'), app, { recursive: true, filter: (s) => !/__tests__|\.plover-build|\.scratch/.test(s) });
cpSync(join(repo, 'kanban', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
for (const d of ['lists', 'tickets', 'claims', 'columns']) {
  if (existsSync(join(kanban, d))) cpSync(join(kanban, d), join(root, '.kanban', d), { recursive: true });
}
// A worktree's link, as .kanban has, which the board starts only over; no repository behind
// it, so the sync does nothing.
writeFileSync(join(root, '.kanban', '.git'), 'gitdir: none\n');

// The load: processes of their own, so the board's CPU time stays its own.
const busy = Array.from({ length: load }, () => spawn(process.execPath, ['-e', 'for (;;) {}'], { stdio: 'ignore' }));
const end = (code) => {
  for (const b of busy) b.kill();
  rmSync(root, { recursive: true, force: true });
  process.exit(code);
};

// What a step sent and read.
let counts = new Map();
let messages = 0;
let reads = 0;
const nameOf = (f) => (typeof f === 'string' && f.startsWith(app) ? relative(app, f).replace(/\.(bv|mjs)$/, '') : f);
// An address: an actor's file as `nameOf` gives it, or its path from the app; its scope dropped.
const toOf = (to) => nameOf(String(to ?? '').split(':')[0]).replace(/^\/|\.(bv|mjs)$/g, '');
const trace = {
  message(from, msg) {
    messages++;
    const op = msg.re !== undefined || msg.ex !== undefined ? '(reply)' : (typeof msg.op === 'string' ? msg.op : Object.keys(msg.op ?? {})[0]);
    const k = `${nameOf(from)} → ${toOf(msg.to)} ${op}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  },
  read() { reads++; },
};
const tally = () => {
  const t = { messages, reads, counts };
  counts = new Map();
  messages = 0;
  reads = 0;
  return t;
};
const commonest = (cs) => [...cs].sort((a, b) => b[1] - a[1]).slice(0, 4);

let paints = 0;
let bytes = 0;
const stdin = Object.assign(new EventEmitter(), { isTTY: true, setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const write = (s) => {
  bytes += Buffer.byteLength(s);
  if (s.startsWith('\x1b[H')) paints++;
  return true;
};
const stdout = Object.assign(new EventEmitter(), { columns: 200, rows: 50, write });
const proc = { env: { TERM_PROGRAM: 'iTerm.app', KANBAN_POLL: '100000' }, stdin, stdout, on() {}, exit() {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const painted = async (n) => { while (paints < n) await sleep(1); };
// Until no message has been sent for 300 ms; the time it took, those 300 ms left out.
const quiet = async (from) => {
  let last = -1;
  while (last !== messages) { last = messages; await sleep(300); }
  return performance.now() - from - 300;
};

console.log(`target: ${target}; load: ${load} busy processes, ${cpus().length} cores`);
let t = performance.now();
await build(appOf('kanban/bv', { root }), { target });
console.log(`build ${(performance.now() - t).toFixed(0)} ms`);
t = performance.now();
const host = await start([appOf('kanban/bv', { root })], { process: proc, spawn: () => ({ status: 0 }), trace, target, args: [join(root, '.kanban')] });
await painted(1);
console.log(`first paint ${(performance.now() - t).toFixed(0)} ms`);
const startup = await quiet(t);
const s = tally();
console.log(`start, until quiet ${startup.toFixed(0)} ms, ${s.messages} messages, ${s.reads} reads`);
for (const [k, n] of commonest(s.counts)) console.log(`${String(n).padStart(8)}  ${k}`);

// Each press of a kind: its time to paint, the board's CPU, bytes written, and what it sent.
const kinds = new Map();
const press = async (k, kind) => {
  const p = paints;
  bytes = 0;
  const cpu = process.cpuUsage();
  t = performance.now();
  stdin.emit('data', k);
  await painted(p + 1);
  const toPaint = performance.now() - t;
  const used = process.cpuUsage(cpu);
  const written = bytes;
  await quiet(t);
  const { messages: m, reads: r, counts: c } = tally();
  if (!kinds.has(kind)) kinds.set(kind, []);
  kinds.get(kind).push({ toPaint, cpu: (used.user + used.system) / 1000, bytes: written, messages: m, reads: r, counts: c });
};

const session = new Session();
session.connect();
await session.post('Profiler.enable');
await session.post('Profiler.setSamplingInterval', { interval: 100 });
await session.post('Profiler.start');
for (let i = 0; i < presses; i++) await press(i % 2 ? '\x1b[A' : '\x1b[B', 'cursor (up, down)');
for (let i = 0; i < Math.max(1, Math.round(presses / 5)); i++) await press(i % 2 ? '\x1b[D' : '\x1b[C', 'column (left, right)');
await press(' ', 'grab (space)');
await press('\x1b[B', 'carry (down)');
await press('\r', 'drop (enter)');
const { profile } = await session.post('Profiler.stop');
session.disconnect();

const ranked = (xs) => [...xs].sort((a, b) => a - b);
const median = (xs) => ranked(xs)[Math.floor(xs.length / 2)];
const p90 = (xs) => ranked(xs)[Math.min(xs.length - 1, Math.floor(xs.length * 0.9))];
const ms = (x) => x.toFixed(0).padStart(6);
console.log(`\n${'key'.padEnd(22)} presses  to paint: median    p90 slowest    cpu  bytes  messages  reads`);
for (const [kind, rs] of kinds) {
  const paint = rs.map(r => r.toPaint);
  console.log(`${kind.padEnd(22)} ${String(rs.length).padStart(7)}  ${' '.repeat(9)}${ms(median(paint))} ${ms(p90(paint))} ${ms(Math.max(...paint))} ${ms(median(rs.map(r => r.cpu)))} ${String(median(rs.map(r => r.bytes))).padStart(6)} ${String(median(rs.map(r => r.messages))).padStart(9)} ${String(median(rs.map(r => r.reads))).padStart(6)}`);
}
const all = new Map();
for (const rs of kinds.values()) for (const r of rs) for (const [k, n] of r.counts) all.set(k, (all.get(k) ?? 0) + n);
console.log('\nmessages over all the keys, most frequent:');
for (const [k, n] of commonest(all)) console.log(`${String(n).padStart(8)}  ${k}`);

// The keys' CPU from the profile's samples: each function's own time, and by kind of work.
const nodes = new Map(profile.nodes.map(n => [n.id, n.callFrame]));
const own = new Map();
profile.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)));
const kindOf = ({ functionName: f, url }) => {
  if (['(program)', '(garbage collector)'].includes(f)) return f;
  if (/^#(selfSend|dispatch|send|fire)$|^(receive|_matchTypes)$/.test(f)) return 'messages: send, dispatch, match';
  if (/^(pack|one|splat)$|^_bv(As|Wire)|^_bv_(to|from)_wire/.test(f)) return 'packing and type checks';
  if (/^_bv_text_/.test(f)) return 'Text escaping and mapping';
  if (/^_bv_list_|^_List|^_L_/.test(f)) return 'List operations';
  if (/^_bv_eq$/.test(f)) return 'equality';
  if (/build\.mjs/.test(url)) return 'the board\'s own code';
  if (/\/plover\/|\/system\//.test(url)) return 'plover host';
  return 'node';
};
const byKind = new Map();
const byFunction = new Map();
let total = 0;
for (const [id, us] of own) {
  const cf = nodes.get(id);
  if (cf.functionName === '(idle)' || /inspector/.test(cf.url)) continue;
  total += us;
  const k = kindOf(cf);
  byKind.set(k, (byKind.get(k) ?? 0) + us);
  // A built actor by its source file; its line is the generated code's.
  const file = cf.url.replace(/\?.*$/, '').replace(/^.*\/kanban\/bv\//, '').replace(/^\.plover-build\/(.*)\.build\/build\.mjs$/, '$1 (built)');
  const where = `${cf.functionName || '(anonymous)'}  ${file}:${cf.lineNumber + 1}`;
  byFunction.set(where, (byFunction.get(where) ?? 0) + us);
}
const share = (us) => `${(100 * us / total).toFixed(1).padStart(5)}%`;
console.log(`\nCPU over all the keys: ${(total / 1000).toFixed(0)} ms, the profiler's own left out, by kind of work`);
for (const [k, us] of [...byKind].sort((a, b) => b[1] - a[1])) console.log(`  ${share(us)}  ${k}`);
console.log(`\nby function, its own time (the top ${top})`);
for (const [k, us] of [...byFunction].sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(`  ${share(us)}  ${k}`);

host.close();
end(0);
