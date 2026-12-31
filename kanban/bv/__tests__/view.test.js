import { EventEmitter } from 'events';
import { appendFileSync, cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// The board's view, its root (kanban/bv/__main__.bv), run by wire over a .kanban of
// its own, on a stand-in terminal: what it paints, as the screen's lines. A reversed run (the
// cursor) shows as «…», a carried card as […] and the card under the pointer (grey) as {…}, to
// their full width; bold and dim are dropped.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-view-'));
const app = join(root, 'kanban', 'bv');
const lists = join(root, '.kanban', 'lists');
const tickets = join(root, '.kanban', 'tickets');
mkdirSync(app, { recursive: true });
mkdirSync(lists, { recursive: true });
mkdirSync(tickets, { recursive: true });
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.wire-build|\.scratch/.test(src) });
writeFileSync(join(root, '.kanban', 'columns'), 'ideas   Ideas\ntodo    To Do\ndone    Done\n');
// .kanban as a worktree has it: the board starts only over one.
writeFileSync(join(root, '.kanban', '.git'), 'gitdir: none\n');
writeFileSync(join(lists, 'ideas'), 'alpha\nbeta\ngamma\n');
writeFileSync(join(lists, 'todo'), 'delta\n');
writeFileSync(join(tickets, 'alpha.md'), '# Alpha is a ticket with quite a long title that needs wrapping onto a second line and more\n');
writeFileSync(join(tickets, 'beta.md'), '# Beta\n\nOne.\nTwo.\nThree.\nFour.\nFive.\nSix.\n');
writeFileSync(join(tickets, 'delta.md'), '---\ncommit: https://github.com/o/r/commit/d1e2\n---\n# Delta\n');

// The checkout's origin, on github.com, as git's environment config gives it (the board reads
// it for a ticket's branch's page).
Object.assign(process.env, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'remote.origin.url', GIT_CONFIG_VALUE_0: 'git@github.com:o/r.git' });

const written = [];
const stdin = Object.assign(new EventEmitter(), { isTTY: true, setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 90, rows: 9, write: (s) => { written.push(s); return true; } });
const exits = [];
// The commands it runs, recorded: a stand-in that exits 0. One run in a folder is an editor's,
// and `editing(file)` stands in for the person, given the file it was handed.
const ran = [];
let editing = () => {};
let copying = { status: 0, stderr: '' };
const proc = { env: { TERM_PROGRAM: 'iTerm.app' }, stdin, stdout, on() {}, exit: (code) => { exits.push(code); } };
const host = await start([appOf('kanban/bv', { root })], { args: [join(root, '.kanban')], process: proc, spawn: (command, opts) => {
  if (opts.cwd === undefined) { ran.push({ command, input: opts.input }); return copying; }
  ran.push({ command, cwd: opts.cwd });
  editing(join(opts.cwd, command.match(/"(.*)"/)[1]));
  return { status: 0 };
} });

// The cursor's card as «…», a carried one as […] and the pointer's as {…}: each style runs to the reset that doesn't
// start it again (a claim's colours inside it reset and restart it).
const span = (open, l, r) => (s) => s.replace(new RegExp(`${open}((?:[^\\x1b]|\\x1b\\[0m${open}|\\x1b\\[(?!0m)[0-9;]*m)*)\\x1b\\[0m`, 'g'), (_, inner) => `${l}${inner}${r}`);
const marked = (s) => span('\\x1b\\[90m', '{', '}')(span('\\x1b\\[30;43m', '[', ']')(span('\\x1b\\[(?:1;)?7m', '«', '»')(s)));

// The screen after the next paint, its trailing spaces dropped.
const screen = async () => {
  for (const end = Date.now() + 10000; Date.now() < end && !written.some((w) => w.startsWith('\x1b[H'));) await new Promise((r) => setTimeout(r, 10));
  await new Promise((r) => setTimeout(r, 30));
  const last = written.filter((w) => w.startsWith('\x1b[H')).pop() ?? '';
  written.length = 0;
  const lines = marked(last).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
    .split('\r\n').map((l) => l.trimEnd());
  return lines;
};
const key = async (k) => { stdin.emit('data', k); return screen(); };

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the board\'s view', () => {
  it('opens in split mode: the board in its top three quarters, the selected ticket below', async () => {
    expect(await screen()).toEqual([
      '« Ideas 1 / 3                               »    To Do 1                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '«- Alpha is a ticket with quite a long title»   - Delta',
      '«  that needs wrapping onto a second line a…»',
      '- Beta',
      '- gamma  (not found here: no ticket file in',
      '  this checkout)',
      '──────────────────────────────────────────────────────────────────────────────────────────',
      ' Alpha is a ticket with quite a long title that needs wrapping onto a second line and mor…',
    ]);
  });

  it('f gives the board the screen: the columns that fit, each card on a line or two, the cursor on the first card, its ticket below', async () => {
    expect(await key('f')).toEqual([
      '« Ideas 1 / 3                               »    To Do 1                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '«- Alpha is a ticket with quite a long title»   - Delta',
      '«  that needs wrapping onto a second line a…»',
      '- Beta',
      '- gamma  (not found here: no ticket file in',
      '  this checkout)',
      'Alpha is a ticket with quite a long title that needs wrapping onto a second line and more…',
      'arrows move  space grab  m move to  j jump to  enter view  / filter  f split  e edit  s r…',
    ]);
  });

  it('down and up step through the column, wrapping at its ends; k is no key', async () => {
    expect(await key('\x1b[B')).toEqual([
      '« Ideas 2 / 3                               »    To Do 1                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Alpha is a ticket with quite a long title   - Delta',
      '  that needs wrapping onto a second line a…',
      '«- Beta                                     »',
      '- gamma  (not found here: no ticket file in',
      '  this checkout)',
      'Beta  (beta)',
      'arrows move  space grab  m move to  j jump to  enter view  / filter  f split  e edit  s r…',
    ]);
    expect((await key('\x1b[B'))[0]).toBe('« Ideas 3 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[B'))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
    expect((await key('k'))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[A'))[0]).toBe('« Ideas 3 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[A'))[7]).toBe('Beta  (beta)');
  });

  it('home and end, [ and ], and the page keys go to a column\'s ends', async () => {
    expect((await key(']'))[0]).toBe('« Ideas 3 / 3                               »    To Do 1                                  ›');
    expect((await key('['))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[F'))[0]).toBe('« Ideas 3 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[H'))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[6~'))[0]).toBe('« Ideas 3 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[5~'))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
  });

  it('a press on a card puts the cursor on it; a press on no card does nothing', async () => {
    // Cells as the terminal reports them, from 1, 1: Ideas's cards from x 1, To Do's from 47, both
    // from line 3, under the header and rule.
    expect((await key('\x1b[<0;6;5M')).slice(0, 5)).toEqual([
      '« Ideas 2 / 3                               »    To Do 1                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Alpha is a ticket with quite a long title   - Delta',
      '  that needs wrapping onto a second line a…',
      '«- Beta                                     »',
    ]);
    expect((await key('\x1b[<0;6;5m'))[0]).toBe('« Ideas 2 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[<0;51;3M'))[2]).toBe('- Alpha is a ticket with quite a long title   «- Delta                                    »');
    for (const cell of ['45;3', '6;2', '51;5']) {
      expect((await key(`\x1b[<0;${cell}M`))[0]).toBe(' Ideas 3                                      « To Do 1 / 1                              ›»');
    }
  });

  it('the card under the pointer shows grey, the cursor\'s as it was; a move on the same card paints nothing; a key clears it', async () => {
    expect((await key('\x1b[<35;6;5M')).slice(2, 5)).toEqual([
      '- Alpha is a ticket with quite a long title   «- Delta                                    »',
      '  that needs wrapping onto a second line a…',
      '{- Beta                                     }',
    ]);
    stdin.emit('data', '\x1b[<35;9;5M');
    await new Promise((r) => setTimeout(r, 200));
    expect(written.filter((w) => w.startsWith('\x1b[H'))).toEqual([]);
    expect((await key('\x1b[<35;9;4M')).slice(2, 5)).toEqual([
      '{- Alpha is a ticket with quite a long title}   «- Delta                                    »',
      '{  that needs wrapping onto a second line a…}',
      '- Beta',
    ]);
    expect((await key('\x1b[<35;51;3M')).slice(2, 4)).toEqual([
      '- Alpha is a ticket with quite a long title   «- Delta                                    »',
      '  that needs wrapping onto a second line a…',
    ]);
    await key('\x1b[<35;6;5M');
    expect((await key('\x1b[B'))[4]).toBe('- Beta');
    expect((await key('\x1b[<35;6;5M'))[4]).toBe('{- Beta                                     }');
    expect((await key('\x1b[<35;6;8M'))[4]).toBe('- Beta');
  });

  it('a second press on a card at once peeks at it; the wheel steps the row of the column under the pointer', async () => {
    await key('\x1b[<0;6;3M');
    await key('\x1b[<0;51;3M');
    expect((await key('\x1b[<0;51;3M')).slice(0, 2)).toEqual([' Delta', ' To Do  ·  delta.md']);
    expect((await key('\x1b'))[0]).toBe(' Ideas 3                                      « To Do 1 / 1                              ›»');
    expect((await key('\x1b[<0;6;3M'))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[<65;6;4M'))[0]).toBe('« Ideas 2 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[<64;6;4M'))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
  });

  it('a press moved off its cell carries the card under the pointer, to a row of a column or after its last card; the release drops it', async () => {
    await key('\x1b[<0;6;5M');
    expect((await key('\x1b[<32;51;3M')).slice(0, 4)).toEqual([
      ' Ideas 2                                      « To Do 1 / 2                              ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Alpha is a ticket with quite a long title   [- Beta                                     ]',
      '  that needs wrapping onto a second line a…   - Delta',
    ]);
    expect((await key('\x1b[<32;51;6M')).slice(2, 4)).toEqual([
      '- Alpha is a ticket with quite a long title   - Delta',
      '  that needs wrapping onto a second line a…   [- Beta                                     ]',
    ]);
    expect((await key('\x1b[<0;51;6m'))[3]).toBe('  that needs wrapping onto a second line a…   «- Beta                                     »');
    expect([readFileSync(join(lists, 'ideas'), 'utf8'), readFileSync(join(lists, 'todo'), 'utf8')]).toEqual(['alpha\ngamma\n', 'delta\nbeta\n']);
    await key('\x1b[<0;51;4M');
    expect((await key('\x1b[<32;6;5M')).slice(4, 6)).toEqual([
      '[- Beta                                     ]',
      '- gamma  (not found here: no ticket file in',
    ]);
    await key('\x1b[<0;6;5m');
    expect([readFileSync(join(lists, 'ideas'), 'utf8'), readFileSync(join(lists, 'todo'), 'utf8')]).toEqual(['alpha\nbeta\ngamma\n', 'delta\n']);
  });

  it('a card carried to the screen\'s edge brings the hidden column beyond into view; esc puts it back, and the release then drops nothing', async () => {
    await key('\x1b[<0;6;3M');
    expect((await key('\x1b[<32;90;3M')).slice(0, 4)).toEqual([
      '‹To Do 1                                      « Done 1 / 1                                »',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Delta                                       [✓ Alpha is a ticket with quite a long title]',
      '                                              [  that needs wrapping onto a second line a…]',
    ]);
    expect((await key('\x1b'))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[<0;90;3m'))[2]).toBe('«- Alpha is a ticket with quite a long title»   - Delta');
    expect([readFileSync(join(lists, 'ideas'), 'utf8'), existsSync(join(lists, 'done'))]).toEqual(['alpha\nbeta\ngamma\n', false]);
  });

  it('right and left cross to the card nearest the same line, the window of columns following; they wrap', async () => {
    expect((await key('\x1b[C')).slice(0, 3)).toEqual([
      ' Ideas 3                                      « To Do 1 / 1                              ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Alpha is a ticket with quite a long title   «- Delta                                    »',
    ]);
    expect((await key('\x1b[C')).slice(0, 3)).toEqual([
      '‹To Do 1                                      « Done 0                                    »',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Delta',
    ]);
    expect((await key('\x1b[C'))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
    expect((await key('\x1b[D'))[0]).toBe('‹To Do 1                                      « Done 0                                    »');
    expect((await key('\x1b[D'))[0]).toBe('«‹To Do 1 / 1                               »    Done 0');
    expect((await key('\x1b[D'))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
  });

  it('a column scrolls to keep the cursor\'s card whole', async () => {
    stdout.rows = 7;
    stdout.emit('resize');
    expect((await screen()).slice(2, 5)).toEqual([
      '«- Alpha is a ticket with quite a long title»   - Delta',
      '«  that needs wrapping onto a second line a…»',
      '- Beta',
    ]);
    expect((await key(']')).slice(2, 5)).toEqual([
      '- Beta                                        - Delta',
      '«- gamma  (not found here: no ticket file in»',
      '«  this checkout)                           »',
    ]);
    stdout.rows = 9;
    stdout.emit('resize');
    await screen();
    expect((await key('['))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
  });

  it('a ticket retitled on disk lays its card out again: a shorter card lets the column scroll back', async () => {
    stdout.rows = 8;
    stdout.emit('resize');
    await screen();
    expect((await key(']')).slice(2, 5)).toEqual([
      '- Beta                                        - Delta',
      '«- gamma  (not found here: no ticket file in»',
      '«  this checkout)                           »',
    ]);
    const long = readFileSync(join(tickets, 'alpha.md'), 'utf8');
    // A title's backslashes are one wide each, as they show: the card beside it stays in its column.
    writeFileSync(join(tickets, 'alpha.md'), String.raw`# Alpha \\ two` + '\n');
    let lines = await screen();
    for (let i = 0; i < 20 && !(lines[2] ?? '').startsWith('- Alpha '); i++) lines = await screen();
    expect(lines.slice(2, 6)).toEqual([
      String.raw`- Alpha \\ two                                - Delta`,
      '- Beta',
      '«- gamma  (not found here: no ticket file in»',
      '«  this checkout)                           »',
    ]);
    writeFileSync(join(tickets, 'alpha.md'), long);
    lines = await screen();
    for (let i = 0; i < 20 && !(lines[2] ?? '').startsWith('- Beta '); i++) lines = await screen();
    stdout.rows = 9;
    stdout.emit('resize');
    await screen();
    expect((await key('['))[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
  });

  it('a resize paints again at the new size: one column below a 45-wide screen', async () => {
    stdout.columns = 40;
    stdout.emit('resize');
    expect((await screen()).slice(0, 4)).toEqual([
      '« Ideas 1 / 3                           ›»',
      '────────────────────────────────────────',
      '«- Alpha is a ticket with quite a long   »',
      '«  title that needs wrapping onto a seco…»',
    ]);
    stdout.columns = 90;
    stdout.emit('resize');
    expect((await screen())[0]).toBe('« Ideas 1 / 3                               »    To Do 1                                  ›');
  });

  it('paints again as the board changes on disk', async () => {
    writeFileSync(join(lists, 'todo'), 'delta\nomega\n');
    let lines = await screen();
    for (let i = 0; i < 20 && !lines[0].includes('To Do 2'); i++) lines = await screen();
    expect(lines.slice(0, 5)).toEqual([
      '« Ideas 1 / 3                               »    To Do 2                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '«- Alpha is a ticket with quite a long title»   - Delta',
      '«  that needs wrapping onto a second line a…»   - omega  (not found here: no ticket file in',
      '- Beta                                          this checkout)',
    ]);
  });

  it('space grabs the card under the cursor, the arrows carry it, and esc puts it back', async () => {
    expect(await key(' ')).toEqual([
      '« Ideas 1 / 3                               »    To Do 2                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '[- Alpha is a ticket with quite a long title]   - Delta',
      '[  that needs wrapping onto a second line a…]   - omega  (not found here: no ticket file in',
      '- Beta                                          this checkout)',
      '- gamma  (not found here: no ticket file in',
      '  this checkout)',
      'Alpha is a ticket with quite a long title that needs wrapping onto a second line and more…',
      'arrows carry  enter/space drop  esc cancel',
    ]);
    expect((await key('\x1b[B')).slice(0, 5)).toEqual([
      '« Ideas 2 / 3                               »    To Do 2                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Beta                                        - Delta',
      '[- Alpha is a ticket with quite a long title]   - omega  (not found here: no ticket file in',
      '[  that needs wrapping onto a second line a…]     this checkout)',
    ]);
    expect((await key('\x1b[C')).slice(0, 7)).toEqual([
      ' Ideas 2                                      « To Do 2 / 3                              ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Beta                                        - Delta',
      '- gamma  (not found here: no ticket file in   [- Alpha is a ticket with quite a long title]',
      '  this checkout)                              [  that needs wrapping onto a second line a…]',
      '                                              - omega  (not found here: no ticket file in',
      '                                                this checkout)',
    ]);
    expect(await key('\x1b')).toEqual([
      '« Ideas 1 / 3                               »    To Do 2                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '«- Alpha is a ticket with quite a long title»   - Delta',
      '«  that needs wrapping onto a second line a…»   - omega  (not found here: no ticket file in',
      '- Beta                                          this checkout)',
      '- gamma  (not found here: no ticket file in',
      '  this checkout)',
      'Alpha is a ticket with quite a long title that needs wrapping onto a second line and more…',
      'arrows move  space grab  m move to  j jump to  enter view  / filter  f split  e edit  s r…',
    ]);
  });

  it('enter drops it: its column\'s list holds it where it is, and no other list does', async () => {
    await key(' ');
    await key('\x1b[C');
    expect((await key('\r')).slice(0, 4)).toEqual([
      ' Ideas 2                                      « To Do 1 / 3                              ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Beta                                        «- Alpha is a ticket with quite a long title»',
      '- gamma  (not found here: no ticket file in   «  that needs wrapping onto a second line a…»',
    ]);
    expect([readFileSync(join(lists, 'ideas'), 'utf8'), readFileSync(join(lists, 'todo'), 'utf8')]).toEqual(['beta\ngamma\n', 'alpha\ndelta\nomega\n']);
  });

  it('m moves it by a column\'s key, to the column\'s top; backspace puts it back, and space drops it', async () => {
    expect((await key('m'))[8]).toBe('Move to: █                                                    enter/space drop  esc cancel');
    expect(await key('d')).toEqual([
      '‹To Do 2                                      « Done 1 / 1                                »',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Delta                                       [✓ Alpha is a ticket with quite a long title]',
      '- omega  (not found here: no ticket file in   [  that needs wrapping onto a second line a…]',
      '  this checkout)',
      '',
      '',
      'Alpha is a ticket with quite a long title that needs wrapping onto a second line and more…',
      'Move to: d█  → Done                                           enter/space drop  esc cancel',
    ]);
    expect((await key('x'))[8]).toBe('Move to: d█  → Done  (no column\'s key is "x")                 enter/space drop  esc cancel');
    expect((await key('\x7f')).slice(0, 3)).toEqual([
      '«‹To Do 1 / 3                               »    Done 0',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '[- Alpha is a ticket with quite a long title]',
    ]);
    expect((await key('i'))[8]).toBe('Move to: i█  → Ideas                                          enter/space drop  esc cancel');
    expect((await key(' ')).slice(2, 4)).toEqual([
      '«- Alpha is a ticket with quite a long title»   - Delta',
      '«  that needs wrapping onto a second line a…»   - omega  (not found here: no ticket file in',
    ]);
    expect([readFileSync(join(lists, 'ideas'), 'utf8'), readFileSync(join(lists, 'todo'), 'utf8')]).toEqual(['alpha\nbeta\ngamma\n', 'delta\nomega\n']);
  });

  it('j jumps to a column by its key, onto its first card: the only column with it at once; of more, the key again goes on, enter stays, esc goes back', async () => {
    expect((await key('j'))[8]).toBe('Jump to: █                                                      enter/space stay  esc back');
    const landed = await key('t');
    expect([landed[0], landed[8]]).toEqual([
      ' Ideas 3                                      « To Do 1 / 2                              ›»',
      'arrows move  space grab  m move to  j jump to  enter view  / filter  f split  e edit  s r…',
    ]);
    await key('{');
    // Drafts and Done both have `d`.
    writeFileSync(join(root, '.kanban', 'columns'), 'ideas   Ideas\ntodo    To Do\ndone    Done\ndrafts  Drafts\n');
    for (let i = 0; i < 50 && !(await key('r'))[0].includes('›'); i++) await new Promise((r) => setTimeout(r, 20));
    for (let i = 0; i < 50; i++) {
      await key('j');
      if ((await key('d'))[8].startsWith('Jump to: d█  → Done')) break;
      await key('\x1b');
      await new Promise((r) => setTimeout(r, 20));
    }
    expect((await key('d'))[8]).toBe('Jump to: d█  → Drafts                                           enter/space stay  esc back');
    expect((await key('x'))[8]).toBe('Jump to: d█  → Drafts  (no column\'s key is "x")                 enter/space stay  esc back');
    expect((await key('\x1b'))[0]).toBe('« Ideas 1 / 3                               »    To Do 2                                  ›');
    await key('j');
    await key('d');
    expect((await key('\r'))[0]).toBe('‹To Do 2                                      « Done 0                                   ›»');
    writeFileSync(join(root, '.kanban', 'columns'), 'ideas   Ideas\ntodo    To Do\ndone    Done\n');
    for (let i = 0; i < 50 && (await key('r'))[0].includes('›'); i++) await new Promise((r) => setTimeout(r, 20));
    await key('{');
  });

  it('{ and } go to the leftmost and rightmost columns', async () => {
    expect((await key('{'))[0]).toBe('« Ideas 1 / 3                               »    To Do 2                                  ›');
    expect((await key('}'))[0]).toBe('‹To Do 2                                      « Done 0                                    »');
    expect((await key('{'))[0]).toBe('« Ideas 1 / 3                               »    To Do 2                                  ›');
  });

  it('a carried card: } and { carry it to the ends, f toggles the split, j takes it by a column\'s key as m does', async () => {
    await key(' ');
    expect((await key('}')).slice(0, 3)).toEqual([
      '‹To Do 2                                      « Done 1 / 1                                »',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Delta                                       [✓ Alpha is a ticket with quite a long title]',
    ]);
    expect((await key('{'))[0]).toBe('« Ideas 1 / 3                               »    To Do 2                                  ›');
    expect((await key('f'))[7]).toBe('──────────────────────────────────────────────────────────────────────────────────────────');
    expect((await key('f'))[7]).toBe('Alpha is a ticket with quite a long title that needs wrapping onto a second line and more…');
    expect((await key('j'))[8]).toBe('Move to: █                                                    enter/space drop  esc cancel');
    expect((await key('t'))[0]).toBe(' Ideas 2                                      « To Do 1 / 3                              ›»');
    expect((await key('\x1b'))[0]).toBe('« Ideas 1 / 3                               »    To Do 2                                  ›');
    expect([readFileSync(join(lists, 'ideas'), 'utf8'), readFileSync(join(lists, 'todo'), 'utf8')]).toEqual(['alpha\nbeta\ngamma\n', 'delta\nomega\n']);
  });

  it('enter peeks at the ticket: its title, column and file, its front matter, then its body', async () => {
    expect(await key('\r')).toEqual([
      ' Alpha is a ticket with quite a long title that needs wrapping onto a second line and more',
      ' Ideas  ·  alpha.md',
      '──────────────────────────────────────────────────────────────────────────────────────────',
      ' (no description)',
      '',
      '',
      '',
      '',
      'arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  fn-click…',
    ]);
  });

  it('j and k walk to the next card, h and l across, past empty columns, the peek following; the arrows scroll it, up and down a line, left and right a page', async () => {
    expect(await key('j')).toEqual([
      ' Beta',
      ' Ideas  ·  beta.md',
      '──────────────────────────────────────────────────────────────────────────────────────────',
      ' One.',
      ' Two.',
      ' Three.',
      ' Four.',
      ' Five.',
      '1-5/6  arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  f…',
    ]);
    expect((await key('\x1b[6~')).slice(3)).toEqual([' Two.', ' Three.', ' Four.', ' Five.', ' Six.', '2-6/6  arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  f…']);
    expect((await key('\x1b[H'))[8]).toBe('1-5/6  arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  f…');
    expect((await key('\x1b[B')).slice(3)).toEqual([' Two.', ' Three.', ' Four.', ' Five.', ' Six.', '2-6/6  arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  f…']);
    expect((await key('\x1b[A'))[8]).toBe('1-5/6  arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  f…');
    expect((await key('\x1b[C'))[8]).toBe('2-6/6  arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  f…');
    expect((await key('\x1b[D'))[8]).toBe('1-5/6  arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  f…');
    expect((await key('l')).slice(0, 4)).toEqual([
      ' omega  (not found here: no ticket file in this checkout)',
      ' To Do  ·  omega.md',
      '──────────────────────────────────────────────────────────────────────────────────────────',
      ' (no description)',
    ]);    // Past the empty column, wrapping to the first; and back, past it again.
    expect((await key('l')).slice(0, 2)).toEqual([' Alpha is a ticket with quite a long title that needs wrapping onto a second line and more', ' Ideas  ·  alpha.md']);
    // Its front matter as written, between its file and the rule.
    expect((await key('h')).slice(0, 5)).toEqual([
      ' Delta',
      ' To Do  ·  delta.md',
      ' commit: https://github.com/o/r/commit/d1e2',
      '──────────────────────────────────────────────────────────────────────────────────────────',
      ' (no description)',
    ]);
  });

  it('esc closes it, on the card it reached; f turns the split pane on and off', async () => {
    expect((await key('\x1b')).slice(7)).toEqual(['Delta  (delta)', 'arrows move  space grab  m move to  j jump to  enter view  / filter  f split  e edit  s r…']);
    expect((await key('f')).slice(7)).toEqual([
      '──────────────────────────────────────────────────────────────────────────────────────────',
      ' Delta · delta.md',
    ]);
    expect((await key('f')).slice(7)).toEqual(['Delta  (delta)', 'arrows move  space grab  m move to  j jump to  enter view  / filter  f split  e edit  s r…']);
  });

  it('/ starts a filter: typing narrows every column as it goes, the cursor staying on its card while that matches', async () => {
    expect((await key('/'))[8]).toBe('Filter: █                                                       enter or / done  esc clear');
    // A ticket with no file matches by its slug alone.
    expect((await key('d')).slice(0, 5)).toEqual([
      ' Ideas 1                                      « To Do 1 / 1                              ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Alpha is a ticket with quite a long title   «- Delta                                    »',
      '  that needs wrapping onto a second line a…',
      '',
    ]);
    expect((await key('e')).slice(0, 3)).toEqual([
      ' Ideas 0                                      « To Do 1 / 1                              ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '                                              «- Delta                                    »',
    ]);
    expect((await key('\x7f'))[8]).toBe('Filter: d█                                                      enter or / done  esc clear');
    expect((await key('\x7f'))[0]).toBe(' Ideas 3                                      « To Do 1 / 2                              ›»');
  });

  it('a card that stops matching gives the cursor to a match nearby; space separates words, and space and m are typed', async () => {
    expect((await key('g')).slice(2, 4)).toEqual([
      '- Alpha is a ticket with quite a long title   «- omega  (not found here: no ticket file in»',
      '  that needs wrapping onto a second line a…   «  this checkout)                           »',
    ]);
    expect((await key('a'))[0]).toBe(' Ideas 1                                      « To Do 1 / 1                              ›»');
    await key(' ');
    expect((await key('m'))[8]).toBe('Filter: ga m█                                                   enter or / done  esc clear');
  });

  it('enter keeps the filter; esc then clears it, the cursor on its card', async () => {
    expect((await key('\r'))[8]).toBe('filter "ga m"  / change  esc clear  arrows move  space grab  enter view  e edit  d delete…');
    expect((await key('\x1b')).slice(0, 5)).toEqual([
      ' Ideas 3                                      « To Do 2 / 2                              ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Alpha is a ticket with quite a long title   - Delta',
      '  that needs wrapping onto a second line a…   «- omega  (not found here: no ticket file in»',
      '- Beta                                        «  this checkout)                           »',
    ]);
  });

  it('under a filter, a carried card lands beside the shown card it passes, among all of a column\'s cards', async () => {
    await key('\x1b[A');
    for (const k of ['/', 't', 'a', '\r']) await key(k);
    await key(' ');
    expect((await key('\x1b[D')).slice(0, 4)).toEqual([
      '« Ideas 1 / 2                               »    To Do 0                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '[- Delta                                    ]',
      '- Beta',
    ]);
    await key('\r');
    await new Promise((r) => setTimeout(r, 100));
    expect(readFileSync(join(lists, 'ideas'), 'utf8')).toBe('alpha\ndelta\nbeta\ngamma\n');
    expect((await key('\x1b')).slice(2, 6)).toEqual([
      '- Alpha is a ticket with quite a long title   - omega  (not found here: no ticket file in',
      '  that needs wrapping onto a second line a…     this checkout)',
      '«- Delta                                    »',
      '- Beta',
    ]);
  });

  it('n makes a ticket from a title, above the card under the cursor, its slug the title\'s, numbered when that\'s taken', async () => {
    expect((await key('n'))[8]).toBe('New ticket title:');
    for (const c of 'Delta!') await key(c);
    expect((await key(' '))[8]).toBe('New ticket title: Delta!');
    const lines = await key('\r');
    expect(lines.slice(0, 6)).toEqual([
      '« Ideas 2 / 5                               »    To Do 1                                  ›',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '- Alpha is a ticket with quite a long title   - omega  (not found here: no ticket file in',
      '  that needs wrapping onto a second line a…     this checkout)',
      '«- Delta!                                   »',
      '- Delta',
    ]);
    expect(lines.slice(7)).toEqual(['Delta!  (delta-2)', 'created delta-2.md']);
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    expect(readFileSync(join(tickets, 'delta-2.md'), 'utf8')).toBe(`---\ncreated: ${today}\n---\n# Delta!\n`);
    expect(readFileSync(join(lists, 'ideas'), 'utf8')).toBe('alpha\ndelta-2\ndelta\nbeta\ngamma\n');
  });

  it('d deletes the ticket under the cursor after a y, its file and its card; any other key keeps it', async () => {
    expect((await key('d'))[8]).toBe('Delete delta-2.md? (y/n)');
    expect((await key('x'))[8]).toBe('arrows move  space grab  m move to  j jump to  enter view  / filter  f split  e edit  s r…');
    expect(existsSync(join(tickets, 'delta-2.md'))).toBe(true);
    await key('d');
    expect((await key('y')).slice(7)).toEqual([
      'Delta  (delta)',
      'deleted delta-2.md',
    ]);
    expect(existsSync(join(tickets, 'delta-2.md'))).toBe(false);
    expect(readFileSync(join(lists, 'ideas'), 'utf8')).toBe('alpha\ndelta\nbeta\ngamma\n');
    await key('\x1b[A');
  });

  it('c copies the slug under the cursor and C its title, or says why it couldn\'t; r reads the board again; esc leaves a new title untyped', async () => {
    expect((await key('c'))[8]).toBe('slug copied');
    expect((await key('C'))[8]).toBe('title copied');
    expect(ran).toEqual([{ command: 'pbcopy', input: 'alpha' }, { command: 'pbcopy', input: 'Alpha is a ticket with quite a long title that needs wrapping onto a second line and more' }]);
    copying = { status: 127, stderr: 'sh: pbcopy: command not found\n' };
    expect((await key('c'))[8]).toBe('copy: sh: pbcopy: command not found');
    copying = { status: 0, stderr: '' };
    expect((await key('r'))[8]).toBe('board read again');
    await key('n');
    await key('a');
    expect((await key('\x1b'))[8]).toBe('arrows move  space grab  m move to  j jump to  enter view  / filter  f split  e edit  s r…');
    expect(readdirSync(tickets).sort()).toEqual(['alpha.md', 'beta.md', 'delta.md']);
  });

  it('g opens the branch or commit in its front matter, in the list and in the peek, whose keys name it then; a ticket with none does nothing', async () => {
    ran.length = 0;
    stdout.columns = 220;
    stdout.emit('resize');
    expect((await screen())[8]).not.toContain('g github');
    await key('g');
    expect(ran).toEqual([]);
    expect((await key('\x1b[B'))[8]).toContain('c/C copy slug/title  g github  n new');
    await key('g');
    expect(ran).toEqual([{ command: "open 'https://github.com/o/r/commit/d1e2'", input: '' }]);
    // While it has a branch on origin, the branch compared with main, before its landing commit.
    writeFileSync(join(tickets, 'delta.md'), '---\ncommit: https://github.com/o/r/commit/d1e2\nbranch: t/delta\n---\n# Delta\n');
    expect((await key('r'))[7]).toBe('Delta  (delta)');
    await key('g');
    expect(ran.at(-1)).toEqual({ command: "open 'https://github.com/o/r/compare/main...t/delta'", input: '' });
    writeFileSync(join(tickets, 'delta.md'), '---\ncommit: https://github.com/o/r/commit/d1e2\n---\n# Delta\n');
    await key('r');
    ran.splice(1);
    expect((await key('\r'))[8]).toBe('arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  g github  enter/esc back  fn-click to select');
    await key('g');
    expect(ran.length).toBe(2);
    expect((await key('k'))[8]).toBe('arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  fn-click to select');
    await key('\x1b');
    stdout.columns = 90;
    stdout.emit('resize');
    await screen();
  });

  it('e edits the ticket under the cursor through its scratch file, saving its body under its front matter', async () => {
    writeFileSync(join(tickets, 'alpha.md'), '---\ncreated: 2026-11-30\n---\n# Alpha is a ticket with quite a long title that needs wrapping onto a second line and more\n');
    await screen();
    ran.length = 0;
    const handed = [];
    editing = (file) => { handed.push(readFileSync(file, 'utf8')); writeFileSync(file, `${handed[0]}\nA \\ and a #<tag>.\n`); };
    expect((await key('e'))[8]).toBe('saved alpha.md');
    expect(ran).toEqual([{ command: 'vi ".scratch/alpha.md"', cwd: app }]);
    expect(handed).toEqual(['# Alpha is a ticket with quite a long title that needs wrapping onto a second line and more\n']);
    expect(readFileSync(join(tickets, 'alpha.md'), 'utf8')).toBe('---\ncreated: 2026-11-30\n---\n# Alpha is a ticket with quite a long title that needs wrapping onto a second line and more\n\nA \\ and a #<tag>.\n');
    expect(readdirSync(join(app, '.scratch'))).toEqual([]);
  });

  it('an edit that changes nothing saves nothing', async () => {
    editing = () => {};
    expect((await key('e'))[8]).toBe('alpha.md unchanged');
    expect(readdirSync(join(app, '.scratch'))).toEqual([]);
  });

  it('an edit of a ticket that changed meanwhile is not saved, and its scratch file is kept', async () => {
    editing = (file) => {
      writeFileSync(file, '# Alpha, edited here\n');
      writeFileSync(join(tickets, 'alpha.md'), '# Alpha, edited elsewhere\n');
    };
    expect((await key('e'))[8]).toBe('alpha.md changed while it was edited: not saved (the edit is in .scratch/alpha.md)');
    expect(readFileSync(join(tickets, 'alpha.md'), 'utf8')).toBe('# Alpha, edited elsewhere\n');
    expect(readFileSync(join(app, '.scratch', 'alpha.md'), 'utf8')).toBe('# Alpha, edited here\n');
  });

  it('a fault the host logs is filed as a ticket at the top of Exterminate, once, and the message line says so', async () => {
    const log = join(app, '.scratch', 'faults.log');
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const entry = { time: '2026-12-02T00:00:00.000Z', actor: 'model/tickets.bv', op: 'for_edit', message: { op: 'for_edit' }, reason: 'as TicketFile: got Text', stack: 'Error: x' };
    appendFileSync(log, `${JSON.stringify(entry)}\n`);
    // The first paint after the write may be a late one for the edit before it.
    let line = '';
    for (let i = 0; i < 20 && !line.startsWith('fault'); i++) line = (await screen())[8];
    expect(line).toBe('fault in model/tickets.bv, for_edit: filed fault-model-tickets-bv-for-edit-as-ticketfile-…');
    expect(readFileSync(join(tickets, 'fault-model-tickets-bv-for-edit-as-ticketfile-got-text.md'), 'utf8')).toBe(
      `---\ncreated: ${today}\n---\n# Fault: model/tickets.bv, for_edit: as TicketFile: got Text\n\nLogged by the bv board, 2026-12-02T00:00:00.000Z (.scratch/faults.log):\n\n\`\`\`json\n${JSON.stringify(entry)}\n\`\`\`\n`);
    expect(readFileSync(join(lists, 'exterminate'), 'utf8')).toBe('fault-model-tickets-bv-for-edit-as-ticketfile-got-text\n');
    appendFileSync(log, `${JSON.stringify({ ...entry, time: '2026-12-02T00:00:01.000Z' })}\n`);
    expect((await screen())[8]).toBe('fault in model/tickets.bv, for_edit: filed before (.scratch/faults.log)');
    expect(readFileSync(join(lists, 'exterminate'), 'utf8')).toBe('fault-model-tickets-bv-for-edit-as-ticketfile-got-text\n');
  });

  it('a card dropped from Review into reJected asks why; enter adds the reason to its ticket, dated', async () => {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    writeFileSync(join(root, '.kanban', 'columns'), 'ideas   Ideas\ntodo    To Do\ndone    Done\nreview  Review\nrejected  reJected\n');
    writeFileSync(join(tickets, 'zeta.md'), '# Zeta\n\nDone, it says.\n');
    writeFileSync(join(lists, 'review'), 'zeta\n');
    // Jumping to Review until the new list's card shows there.
    for (let i = 0; i < 50; i++) {
      await key('j');
      if ((await key('r'))[0].includes('Review 1')) break;
      await key('\x1b');
      await new Promise((r) => setTimeout(r, 20));
    }
    // Only Review has `r`: the jump has landed.
    await key(' ');
    await key('j');
    await key('j');
    expect((await key(' '))[8]).toBe('Rejected because: █                                                    enter add  esc skip');
    for (const k of 'no tests') await key(k);
    expect((await key('\r'))[8]).toBe('rejected zeta: reason added');
    expect(readFileSync(join(tickets, 'zeta.md'), 'utf8')).toBe(`# Zeta\n\nDone, it says.\n\n## Rejected ${today}\n\nno tests\n`);
    expect(readFileSync(join(lists, 'rejected'), 'utf8')).toBe('zeta\n');
  });

  it('in the peek, d deletes after a y, the peek going on to the next card, and e edits; its last line says so', async () => {
    writeFileSync(join(tickets, 'eta.md'), '# Eta\n');
    writeFileSync(join(lists, 'rejected'), 'zeta\neta\n');
    for (let i = 0; i < 50 && !(await key('r'))[0].includes('reJected 1 / 2'); i++) await new Promise((r) => setTimeout(r, 20));
    expect((await key('\r'))[0]).toBe(' Zeta');
    expect((await key('d'))[8]).toBe('Delete zeta.md? (y/n)');
    expect((await key('n'))[8]).toBe('arrows scroll  hjkl ticket  e edit  d delete  u under  p parent  enter/esc back  fn-click…');
    await key('d');
    const after = await key('y');
    expect([after[0], after[1], after[8]]).toEqual([' Eta', ' reJected  ·  eta.md', 'deleted zeta.md']);
    expect(existsSync(join(tickets, 'zeta.md'))).toBe(false);
    ran.length = 0;
    editing = () => {};
    expect((await key('e'))[8]).toBe('eta.md unchanged');
    expect(ran).toEqual([{ command: 'vi ".scratch/eta.md"', cwd: app }]);
  });

  it('a change on disk keeps the cursor on its ticket, and a carried card where it is carried; a drop goes by its neighbours', async () => {
    writeFileSync(join(tickets, 'iota.md'), '# Iota\n');
    writeFileSync(join(tickets, 'kappa.md'), '# Kappa\n');
    writeFileSync(join(lists, 'rejected'), 'iota\neta\n');
    let lines = [];
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('Iota')); i++) lines = await screen();
    expect(lines.slice(0, 4)).toEqual([
      '‹Review 0                                     « reJected 2 / 2                           ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '                                              - Iota',
      '                                              «- Eta                                      »',
    ]);
    await key(' ');
    expect((await key('\x1b[A')).slice(0, 4)).toEqual([
      '‹Review 0                                     « reJected 1 / 2                           ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '                                              [- Eta                                      ]',
      '                                              - Iota',
    ]);
    writeFileSync(join(lists, 'rejected'), 'kappa\niota\neta\n');
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('Kappa')); i++) lines = await screen();
    expect(lines.slice(0, 5)).toEqual([
      '‹Review 0                                     « reJected 2 / 3                           ›»',
      '───────────────────────────────────────────   ───────────────────────────────────────────',
      '                                              - Kappa',
      '                                              [- Eta                                      ]',
      '                                              - Iota',
    ]);
    await key('\r');
    expect(readFileSync(join(lists, 'rejected'), 'utf8')).toBe('kappa\neta\niota\n');
  });

  it('a claimed card under the cursor keeps its handle in its station\'s colour', async () => {
    const now = new Date().toISOString();
    mkdirSync(join(root, '.kanban', 'claims'), { recursive: true });
    writeFileSync(join(root, '.kanban', 'claims', 'eta'), `station: elsewhere\nagent: no\nsince: ${now}\nlast: ${now}\n`);
    let raw = '';
    for (const end = Date.now() + 10000; Date.now() < end && !/\x1b\[38;5;\d+m/.test(raw);) {
      await new Promise((r) => setTimeout(r, 20));
      raw = written.filter((w) => w.startsWith('\x1b[H')).pop() ?? '';
    }
    const line = raw.split('\r\n').find((l) => l.includes('Eta'));
    expect(line).toMatch(/^.*\x1b\[7m.*\x1b\[38;5;\d+m[^\x1b]+\x1b\[0m\x1b\[7m/);
    rmSync(join(root, '.kanban', 'claims', 'eta'));
    await screen();
  });

  it('an assigned card no one claims has its station\'s handle in its colour, in any column', async () => {
    writeFileSync(join(root, '.kanban', 'stations'), 'elsewhere\n');
    writeFileSync(join(tickets, 'eta.md'), '---\nassigned: elsewhere\n---\n# Eta\n');
    let raw = '';
    for (const end = Date.now() + 10000; Date.now() < end && !/Eta.*\x1b\[38;5;\d+melse/.test(raw);) {
      await new Promise((r) => setTimeout(r, 20));
      raw = written.filter((w) => w.startsWith('\x1b[H')).pop() ?? raw;
    }
    const line = raw.split('\r\n').find((l) => l.includes('Eta'));
    // Its brackets dim, its handle coloured; the cursor's reverse started again after each.
    expect(line).toMatch(/Eta \x1b\[2m\[\x1b\[0m(\x1b\[7m)?\x1b\[38;5;\d+melse\x1b\[0m(\x1b\[7m)?\x1b\[2m\]/);
    writeFileSync(join(tickets, 'eta.md'), '# Eta\n');
    rmSync(join(root, '.kanban', 'stations'));
    await screen();
  });

  it('s renames the ticket\'s file, its title\'s slug offered: its card, claim and the tickets naming it follow; a slug another ticket has is refused', async () => {
    const now = new Date().toISOString();
    writeFileSync(join(tickets, 'eta.md'), '# Eta Theta\n');
    writeFileSync(join(tickets, 'iota.md'), '# Iota\n\nAfter eta, not eta-ray.\n');
    writeFileSync(join(root, '.kanban', 'claims', 'eta'), `station: elsewhere\nagent: no\nsince: ${now}\nlast: ${now}\n`);
    let lines = [];
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('Eta Theta')); i++) lines = await screen();
    expect((await key('s'))[8]).toBe('Rename eta.md to: eta-theta█                                      enter rename  esc cancel');
    await key('\x1b');
    await key('s');
    for (let i = 0; i < 'eta-theta'.length; i++) await key('\x7f');
    for (const k of 'Theta') await key(k);
    expect((await key('\r'))[8]).toBe('renamed eta.md to theta.md');
    expect(existsSync(join(tickets, 'eta.md'))).toBe(false);
    expect(readFileSync(join(tickets, 'theta.md'), 'utf8')).toBe('# Eta Theta\n');
    expect(readFileSync(join(tickets, 'iota.md'), 'utf8')).toBe('# Iota\n\nAfter theta, not eta-ray.\n');
    expect(readFileSync(join(lists, 'rejected'), 'utf8')).toBe('kappa\ntheta\niota\n');
    expect(existsSync(join(root, '.kanban', 'claims', 'eta'))).toBe(false);
    expect(readFileSync(join(root, '.kanban', 'claims', 'theta'), 'utf8')).toBe(`station: elsewhere\nagent: no\nsince: ${now}\nlast: ${now}\n`);
    await key('s');
    for (let i = 0; i < 'eta-theta'.length; i++) await key('\x7f');
    for (const k of 'kappa') await key(k);
    expect((await key('\r'))[8]).toBe('kappa.md is already a ticket');
    expect(existsSync(join(tickets, 'theta.md'))).toBe(true);
    rmSync(join(root, '.kanban', 'claims', 'theta'));
    await screen();
  });

  it('q leaves, a carried card put back first: the terminal given back, the process ended', async () => {
    const inbox = readFileSync(join(lists, 'ideas'), 'utf8');
    await key(' ');
    await key('\x1b[B');
    written.length = 0;
    stdin.emit('data', 'q');
    for (const end = Date.now() + 10000; Date.now() < end && !exits.length;) await new Promise((r) => setTimeout(r, 10));
    expect(exits).toEqual([0]);
    expect(written.join('')).toContain('\x1b[?1049l');
    expect(readFileSync(join(lists, 'ideas'), 'utf8')).toBe(inbox);
  });
});
