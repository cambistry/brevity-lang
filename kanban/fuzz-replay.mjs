// For kanban/fuzz.py: replays a run's keys into the board's model, each write
// landing before the next key, and exits 1 if its lists differ from the live run's.
//   node kanban/fuzz-replay.mjs <board.mjs> <run.json>
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';

const [BOARD, RUN] = process.argv.slice(2);
const { keys, lists: live } = JSON.parse(fs.readFileSync(RUN, 'utf8'));
const COLS = ['inbox', 'todo', 'queued', 'review', 'done'];
const SLUGS = [...Array(12).keys()].map(i => `t${i}`);

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-replay-')));
const kanban = path.join(root, 'kanban');
const tickets = path.join(root, '.kanban', 'tickets');
const lists = path.join(root, '.kanban', 'lists');
for (const d of [kanban, tickets, lists]) fs.mkdirSync(d, { recursive: true });
fs.copyFileSync(BOARD, path.join(kanban, 'board.mjs'));
fs.copyFileSync(path.join(path.dirname(BOARD), 'station.mjs'), path.join(kanban, 'station.mjs'));
fs.writeFileSync(path.join(root, '.kanban', 'columns'), 'inbox Inbox\ntodo To Do\nqueued Queued\nreview Review\ndone Done\n');
for (const s of SLUGS) fs.writeFileSync(path.join(tickets, `${s}.md`), `---\ncreated: 2026-11-29\n---\n# T ${s}\n`);
const list = (c, slugs) => fs.writeFileSync(path.join(lists, c), slugs.map(s => `${s}\n`).join(''));
list('inbox', SLUGS.slice(0, 6));
list('todo', SLUGS.slice(6));
for (const c of COLS.slice(2)) list(c, []);
const git = (...args) => execFileSync('git', args, { cwd: path.join(root, '.kanban') });
git('init', '-q');
git('add', '-A');
git('-c', 'user.name=fuzz', '-c', 'user.email=fuzz@localhost', 'commit', '-qm', 'lists');

// The screen size the live run had: moving between columns picks the card on the same line.
process.stdout.columns = 160;
process.stdout.rows = 40;
const board = await import(pathToFileURL(path.join(kanban, 'board.mjs')).href);
board.reload();
for (const k of keys) {
  for (const key of k.startsWith('\x1b') ? [k] : [...k]) {
    board.onKey(key);
    await board.enqueue(() => {});
  }
}

const replayed = {};
for (const c of COLS) {
  const p = path.join(lists, c);
  if (fs.existsSync(p)) replayed[c] = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean);
}
fs.rmSync(root, { recursive: true, force: true });
const shape = o => JSON.stringify(COLS.map(c => o[c] || []));
if (shape(replayed) !== shape(live)) {
  console.log(`lists differ\n    live:     ${shape(live)}\n    replayed: ${shape(replayed)}`);
  process.exit(1);
}
