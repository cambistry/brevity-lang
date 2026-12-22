import { EventEmitter } from 'events';
import { cpSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// Inbox on the board's view: named `*` in the columns file, its tickets by date. A card carried
// in it doesn't move up or down, and one carried into it takes the row its date gives it. The
// view as in view.test.js: a reversed run (the cursor) as «…», a carried card as […].
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-inbox-'));
const app = join(root, 'kanban', 'bv');
const lists = join(root, '.kanban', 'lists');
const tickets = join(root, '.kanban', 'tickets');
mkdirSync(app, { recursive: true });
mkdirSync(lists, { recursive: true });
mkdirSync(tickets, { recursive: true });
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.plover-build|\.scratch/.test(src) });
writeFileSync(join(root, '.kanban', 'columns'), 'todo    To Do\n*       Inbox\n');
writeFileSync(join(root, '.kanban', '.git'), 'gitdir: none\n');
writeFileSync(join(lists, 'todo'), 'task\n');
for (const [slug, created] of [['task', '2026-12-03'], ['new', '2026-12-04'], ['mid', '2026-12-02'], ['old', '2026-12-01']]) {
  writeFileSync(join(tickets, `${slug}.md`), `---\ncreated: ${created}\n---\n# ${slug[0].toUpperCase()}${slug.slice(1)}\n`);
}

const written = [];
const stdin = Object.assign(new EventEmitter(), { isTTY: true, setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 90, rows: 9, write: (s) => { written.push(s); return true; } });
const proc = { env: { TERM_PROGRAM: 'iTerm.app' }, stdin, stdout, on() {}, exit() {} };
const host = await start([appOf('kanban/bv', { root })], { args: [join(root, '.kanban')], process: proc, spawn: () => ({ status: 0 }) });

const span = (open, l, r) => (s) => s.replace(new RegExp(`${open}((?:[^\\x1b]|\\x1b\\[0m${open}|\\x1b\\[(?!0m)[0-9;]*m)*)\\x1b\\[0m`, 'g'), (_, inner) => `${l}${inner}${r}`);
const marked = (s) => span('\\x1b\\[30;43m', '[', ']')(span('\\x1b\\[(?:1;)?7m', '«', '»')(s));
const screen = async () => {
  for (const end = Date.now() + 10000; Date.now() < end && !written.some((w) => w.startsWith('\x1b[H')); ) await new Promise((r) => setTimeout(r, 10));
  await new Promise((r) => setTimeout(r, 30));
  const last = written.filter((w) => w.startsWith('\x1b[H')).pop() ?? '';
  written.length = 0;
  return marked(last).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').split('\r\n').map((l) => l.trimEnd());
};
const key = async (k) => { stdin.emit('data', k); return screen(); };

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('Inbox on the board', () => {
  it('is the column the columns file names `*`, its tickets newest first', async () => {
    expect((await key('f')).slice(0, 5)).toEqual([
      '« To Do 1 / 1                               »    Inbox 3',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '«- Task                                     »   - New',
      '                                              - Mid',
      '                                              - Old',
    ]);
  });

  it('a card carried there doesn\'t move up or down: Inbox is ordered by date', async () => {
    await key('\x1b[C');
    await key('\x1b[B');
    await key(' ');
    expect(await key('\x1b[A')).toEqual([
      ' To Do 1                                      « Inbox 2 / 3                               »',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Task                                        - New',
      '                                              [- Mid                                      ]',
      '                                              - Old',
      '',
      '',
      'Mid  (mid)',
      'Inbox is ordered by date',
    ]);
    expect((await key('\x1b[F'))[3]).toBe('                                              [- Mid                                      ]');
  });

  it('a card carried out of Inbox and back takes its dated row again', async () => {
    await key('\x1b[D');
    expect((await key('\x1b[C')).slice(2, 5)).toEqual([
      '- Task                                        - New',
      '                                              [- Mid                                      ]',
      '                                              - Old',
    ]);
    expect((await key('\x1b'))[3]).toBe('                                              «- Mid                                      »');
  });

  it('a card carried into Inbox takes the row its date gives it there, wherever the cursor was', async () => {
    await key('\x1b[B');
    await key('\x1b[D');
    await key(' ');
    expect((await key('\x1b[C')).slice(0, 6)).toEqual([
      ' To Do 0                                      « Inbox 2 / 4                               »',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '                                              - New',
      '                                              [- Task                                     ]',
      '                                              - Mid',
      '                                              - Old',
    ]);
    expect((await key(' ')).slice(2, 6)).toEqual([
      '                                              - New',
      '                                              «- Task                                     »',
      '                                              - Mid',
      '                                              - Old',
    ]);
  });
});
