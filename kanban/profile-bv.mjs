#!/usr/bin/env node
// Measures the bv board (kanban/bv) over a copy of this checkout's .kanban, on a stand-in
// terminal: the time to its first paint and until it's quiet, then per key (a cursor move, and
// a grab, carry and drop) the time to its paint, the messages it sent and the files it read,
// with the most frequent messages. The copy has no git, so the board's sync does nothing.
//
//   node kanban/profile-bv.mjs [<.kanban>]      (this checkout's .kanban by default)
//
// Its numbers are this machine's and this board's: compare runs, not boards.
import { EventEmitter } from 'events';
import { cpSync, existsSync, mkdtempSync, mkdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, relative } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../opre/host.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const kanban = process.argv[2] ?? join(repo, '.kanban');
if (!existsSync(join(kanban, 'tickets'))) {
  console.error(`profile-bv: no tickets in ${kanban}: name a .kanban to measure over`);
  process.exit(1);
}
const root = mkdtempSync(join(tmpdir(), 'profile-bv-'));
const app = join(root, 'kanban', 'bv');
mkdirSync(app, { recursive: true });
cpSync(join(repo, 'kanban', 'bv'), app, { recursive: true, filter: (s) => !/__tests__|\.opre-build|\.scratch/.test(s) });
for (const f of ['station.mjs', 'columns']) cpSync(join(repo, 'kanban', f), join(root, 'kanban', f));
for (const d of ['lists', 'tickets', 'claims']) {
  if (existsSync(join(kanban, d))) cpSync(join(kanban, d), join(root, '.kanban', d), { recursive: true });
}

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
    const op = msg.re !== undefined || msg.ex !== undefined ? '(reply)' : [msg.op].flat().pop();
    const k = `${nameOf(from)} → ${toOf(msg.to)} ${op}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  },
  read() { reads++; },
};
const report = (label, ms) => {
  console.log(`${label.padEnd(34)} ${ms.toFixed(0).padStart(6)} ms ${String(messages).padStart(6)} messages ${String(reads).padStart(6)} reads`);
  for (const [k, n] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4)) console.log(`${''.padEnd(36)}${String(n).padStart(6)}  ${k}`);
  counts = new Map();
  messages = 0;
  reads = 0;
};

let paints = 0;
const stdin = Object.assign(new EventEmitter(), { setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 200, rows: 50, write: (s) => { if (s.startsWith('\x1b[H')) paints++; return true; } });
const proc = { env: { TERM_PROGRAM: 'iTerm.app', KANBAN_POLL: '100000' }, stdin, stdout, on() {}, exit() {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const painted = async (n) => { while (paints < n) await sleep(1); };
// Until no message has been sent for 300 ms; the time it took, those 300 ms left out.
const quiet = async (from) => {
  let last = -1;
  while (last !== messages) { last = messages; await sleep(300); }
  return performance.now() - from - 300;
};

let t = performance.now();
const host = await start([appOf('kanban/bv', { root })], { process: proc, spawn: () => ({ status: 0 }), trace });
await painted(1);
console.log(`first paint ${(performance.now() - t).toFixed(0)} ms, building included`);
report('start, until quiet', await quiet(t));

const key = async (k, label) => {
  const p = paints;
  t = performance.now();
  stdin.emit('data', k);
  await painted(p + 1);
  const toPaint = performance.now() - t;
  await quiet(t);
  report(label, toPaint);
};
for (let i = 0; i < 4; i++) await key(i % 2 ? 'k' : 'j', `${i % 2 ? 'k' : 'j'}: cursor, to paint`);
await key('l', 'l: next column, to paint');
await key(' ', 'space: grab, to paint');
await key('j', 'j: carry, to paint');
await key('\r', 'enter: drop, to paint');
host.close();
rmSync(root, { recursive: true, force: true });
process.exit(0);
