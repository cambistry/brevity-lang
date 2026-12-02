import { EventEmitter } from 'events';
import { cpSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// The board's view (kanban/bv/view.bv), run by opre beside the board's root over a .kanban of
// its own, on a stand-in terminal: what it paints, as the screen's lines. A reversed run (the
// cursor) shows as «…», to its full width; bold and dim are dropped.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-view-'));
const app = join(root, 'kanban', 'bv');
const lists = join(root, '.kanban', 'lists');
const tickets = join(root, '.kanban', 'tickets');
mkdirSync(app, { recursive: true });
mkdirSync(lists, { recursive: true });
mkdirSync(tickets, { recursive: true });
for (const f of ['main.bv', 'tickets.bv', 'lists.bv', 'board.bv', 'view.bv', 'terminal.mjs', 'process.mjs']) cpSync(join(bv, f), join(app, f));
writeFileSync(join(root, 'kanban', 'columns'), 'inbox   Inbox\ntodo    To Do\ndone    Done\n');
writeFileSync(join(lists, 'inbox'), 'alpha\nbeta\ngamma\n');
writeFileSync(join(lists, 'todo'), 'delta\n');
writeFileSync(join(tickets, 'alpha.md'), '# Alpha is a ticket with quite a long title that needs wrapping onto a second line and more\n');
writeFileSync(join(tickets, 'beta.md'), '# Beta\n');
writeFileSync(join(tickets, 'delta.md'), '# Delta\n');

const written = [];
const stdin = Object.assign(new EventEmitter(), { setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 90, rows: 9, write: (s) => { written.push(s); return true; } });
const exits = [];
const proc = { env: { TERM_PROGRAM: 'iTerm.app' }, stdin, stdout, on() {}, exit: (code) => { exits.push(code); } };
const host = await start([appOf('kanban/bv', { root })], { process: proc, spawn: () => ({ status: 0 }) });
host.run();

// The screen after the next paint, its trailing spaces dropped.
const screen = async () => {
  for (let i = 0; i < 200 && !written.some((w) => w.startsWith('\x1b[H')); i++) await new Promise((r) => setTimeout(r, 10));
  await new Promise((r) => setTimeout(r, 30));
  const last = written.filter((w) => w.startsWith('\x1b[H')).pop() ?? '';
  written.length = 0;
  const lines = last.replace(/\x1b\[(?:1;)?7m([^\x1b]*)\x1b\[0m/g, '«$1»').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
    .split('\r\n').map((l) => l.trimEnd());
  return lines;
};
const key = async (k) => { stdin.emit('data', k); return screen(); };

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the board\'s view', () => {
  it('paints the columns that fit, each card on a line or two, the cursor on the first card, its ticket below', async () => {
    expect(await screen()).toEqual([
      '« Inbox 1 / 3                               »    To Do 1                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '«- Alpha is a ticket with quite a long title»   - Delta',
      '«  that needs wrapping onto a second line a…»',
      '- Beta',
      '- gamma  (not found here: no ticket file in',
      '  this checkout)',
      'Alpha is a ticket with quite a long title that needs wrapping onto a second line and more…',
      'arrows move  q quit',
    ]);
  });

  it('down and up step through the column, wrapping at its ends; j and k do too', async () => {
    expect(await key('\x1b[B')).toEqual([
      '« Inbox 2 / 3                               »    To Do 1                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Alpha is a ticket with quite a long title   - Delta',
      '  that needs wrapping onto a second line a…',
      '«- Beta                                     »',
      '- gamma  (not found here: no ticket file in',
      '  this checkout)',
      'Beta  (beta)',
      'arrows move  q quit',
    ]);
    expect((await key('j'))[0]).toBe('« Inbox 3 / 3                               »    To Do 1                                  ›');
    expect((await key('j'))[0]).toBe('« Inbox 1 / 3                               »    To Do 1                                  ›');
    expect((await key('k'))[0]).toBe('« Inbox 3 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[A'))[7]).toBe('Beta  (beta)');
  });

  it('home and end, g and G, and the page keys go to a column\'s ends', async () => {
    expect((await key('G'))[0]).toBe('« Inbox 3 / 3                               »    To Do 1                                  ›');
    expect((await key('g'))[0]).toBe('« Inbox 1 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[F'))[0]).toBe('« Inbox 3 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[H'))[0]).toBe('« Inbox 1 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[6~'))[0]).toBe('« Inbox 3 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[5~'))[0]).toBe('« Inbox 1 / 3                               »    To Do 1                                  ›');
  });

  it('right and left cross to the card nearest the same line, the window of columns following; they wrap', async () => {
    expect((await key('\x1b[C')).slice(0, 3)).toEqual([
      ' Inbox 3                                      « To Do 1 / 1                              ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Alpha is a ticket with quite a long title   «- Delta                                    »',
    ]);
    expect((await key('l')).slice(0, 3)).toEqual([
      '‹To Do 1                                      « Done 0                                    »',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Delta',
    ]);
    expect((await key('l'))[0]).toBe('« Inbox 1 / 3                               »    To Do 1                                  ›');
    expect((await key('h'))[0]).toBe('‹To Do 1                                      « Done 0                                    »');
    expect((await key('\x1b[D'))[0]).toBe('«‹To Do 1 / 1                               »    Done 0');
    expect((await key('h'))[0]).toBe('« Inbox 1 / 3                               »    To Do 1                                  ›');
  });

  it('a column scrolls to keep the cursor\'s card whole', async () => {
    stdout.rows = 7;
    stdout.emit('resize');
    expect((await screen()).slice(2, 5)).toEqual([
      '«- Alpha is a ticket with quite a long title»   - Delta',
      '«  that needs wrapping onto a second line a…»',
      '- Beta',
    ]);
    expect((await key('G')).slice(2, 5)).toEqual([
      '- Beta                                        - Delta',
      '«- gamma  (not found here: no ticket file in»',
      '«  this checkout)                           »',
    ]);
    stdout.rows = 9;
    stdout.emit('resize');
    await screen();
    expect((await key('g'))[0]).toBe('« Inbox 1 / 3                               »    To Do 1                                  ›');
  });

  it('a resize paints again at the new size: one column below a 45-wide screen', async () => {
    stdout.columns = 40;
    stdout.emit('resize');
    expect((await screen()).slice(0, 4)).toEqual([
      '« Inbox 1 / 3                           ›»',
      '────────────────────────────────────────',
      '«- Alpha is a ticket with quite a long   »',
      '«  title that needs wrapping onto a seco…»',
    ]);
    stdout.columns = 90;
    stdout.emit('resize');
    expect((await screen())[0]).toBe('« Inbox 1 / 3                               »    To Do 1                                  ›');
  });

  it('paints again as the board changes on disk', async () => {
    writeFileSync(join(lists, 'todo'), 'delta\nomega\n');
    let lines = await screen();
    for (let i = 0; i < 20 && !lines[0].includes('To Do 2'); i++) lines = await screen();
    expect(lines.slice(0, 5)).toEqual([
      '« Inbox 1 / 3                               »    To Do 2                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '«- Alpha is a ticket with quite a long title»   - Delta',
      '«  that needs wrapping onto a second line a…»   - omega  (not found here: no ticket file in',
      '- Beta                                          this checkout)',
    ]);
  });

  it('q leaves: the terminal given back, the process ended', async () => {
    written.length = 0;
    stdin.emit('data', 'q');
    for (let i = 0; i < 100 && !exits.length; i++) await new Promise((r) => setTimeout(r, 10));
    expect(exits).toEqual([0]);
    expect(written.join('')).toContain('\x1b[?1049l');
  });
});
