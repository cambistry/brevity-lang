import { EventEmitter } from 'events';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// A ticket's children on the board (kanban/bv/model/board.bv's `settle_parents!`, the count in
// __main__.bv's `cardOf`): run by wire over a .kanban of its own on a stand-in terminal, this
// station named by BREVITY_STATION. Pa's steps are k1 and k2, gr's is pa, w2 comes after pa; pb's
// are k3 and k4. A reversed run (the cursor) shows as «…»; the rest of the styling is dropped.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-children-'));
const app = join(root, 'kanban', 'bv');
const lists = join(root, '.kanban', 'lists');
const tickets = join(root, '.kanban', 'tickets');
const claims = join(root, '.kanban', 'claims');
for (const d of [app, lists, tickets, claims]) mkdirSync(d, { recursive: true });
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.wire-build|\.scratch/.test(src) });
writeFileSync(join(root, '.kanban', 'columns'), 'queued  Queued\nactive  Active\ndone    Done\nnope    Nope\n');
writeFileSync(join(root, '.kanban', '.git'), 'gitdir: none\n');
writeFileSync(join(lists, 'queued'), 'pa\nk1\nk2\ngr\nw2\npb\nk3\nk4\n');
writeFileSync(join(lists, 'active'), '');
writeFileSync(join(lists, 'done'), '');
writeFileSync(join(lists, 'nope'), '');
const front = { pa: 'children: k1, k2', gr: 'children: pa', w2: 'after: pa', pb: 'children: k3, k4' };
for (const s of ['pa', 'k1', 'k2', 'gr', 'w2', 'pb', 'k3', 'k4']) {
  writeFileSync(join(tickets, `${s}.md`), `${front[s] ? `---\n${front[s]}\n---\n` : ''}# ${s.toUpperCase()}\n`);
}

const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
const timers = { setInterval, clearInterval, setTimeout, clearTimeout, now: () => NOW };
const written = [];
const stdin = Object.assign(new EventEmitter(), { isTTY: true, setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 200, rows: 16, write: (s) => { written.push(s); return true; } });
const proc = { env: { BREVITY_STATION: 'Christophers-MacBook-Pro-3' }, stdin, stdout, on() {}, exit() {} };
const host = await start([appOf('kanban/bv', { root })], { args: [join(root, '.kanban')], process: proc, timers, spawn: () => ({ status: 0 }) });

// The last paint as written, and as text: the cursor's card «…», the rest of the styling dropped.
const rawScreen = async () => {
  for (const end = Date.now() + 10000; Date.now() < end && !written.some((w) => w.startsWith('\x1b[H'));) await new Promise((r) => setTimeout(r, 10));
  await new Promise((r) => setTimeout(r, 30));
  const last = written.filter((w) => w.startsWith('\x1b[H')).pop() ?? '';
  written.length = 0;
  return last.split('\r\n');
};
const plain = (ls) => ls.map((l) => l.replace(/\x1b\[(?:1;)?7m/g, '«').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').trimEnd());
const screen = async () => plain(await rawScreen());
const key = async (k) => { stdin.emit('data', k); return screen(); };
const rawKey = async (k) => { stdin.emit('data', k); return rawScreen(); };
const until = async (check) => {
  for (const end = Date.now() + 10000; Date.now() < end && !check();) await new Promise((r) => setTimeout(r, 20));
  return check();
};
const text = (slug) => readFileSync(join(tickets, `${slug}.md`), 'utf8');
const list = (status) => readFileSync(join(lists, status), 'utf8').split('\n').filter(Boolean);
// The cursor onto a card, by its title, in the column `col` from the left.
const select = async (col, title) => {
  await key('{');
  for (let i = 0; i < col; i++) await key('\x1b[C');
  let lines = await key('[');
  for (let i = 0; i < 12 && !lines.some((l) => l.includes(`«- ${title}`) || l.includes(`«* ${title}`) || l.includes(`«! ${title}`)); i++) lines = await key('\x1b[B');
  return lines;
};
// The card under the cursor carried `by` columns to the right, and dropped.
const carry = async (by) => {
  await key(' ');
  for (let i = 0; i < by; i++) await key('\x1b[C');
  return key('\r');
};

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('a ticket\'s children on the board', () => {
  it('a parent\'s card ends with its count, bold: of its children, those in Done', async () => {
    let lines = await rawScreen();
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('(0/2)')); i++) lines = await rawScreen();
    expect(lines.find((l) => l.includes('PA'))).toMatch(/PA \x1b\[1m\(0\/2\)\x1b\[22m/);
    expect(plain(lines).find((l) => l.includes('GR'))).toMatch(/- GR \(0\/1\)$/);
    expect(plain(lines).find((l) => l.includes('K1'))).toMatch(/- K1$/);
  });

  it('x highlights the selected ticket\'s children, until the next key, which does nothing else; z its after; w nothing', async () => {
    await select(0, 'PA');
    let lines = await rawKey('x');
    expect(lines.find((l) => l.includes('K1'))).toMatch(/\x1b\[30;46m[^\n]*K1/);
    expect(lines.find((l) => l.includes('K2'))).toMatch(/\x1b\[30;46m[^\n]*K2/);
    expect(lines.find((l) => l.includes('GR'))).not.toMatch(/\x1b\[30;46m/);
    expect(plain(lines).at(-1)).toBe("pa's children, on screen, in cyan: any key ends");
    lines = await rawKey('b');
    expect(lines.find((l) => l.includes('K1'))).not.toMatch(/\x1b\[30;46m/);
    expect(text('pa')).toBe('---\nchildren: k1, k2\n---\n# PA\n');
    expect((await key('w')).at(-1)).not.toMatch(/comes after|children/);
    await select(0, 'K1');
    expect(await key('x')).toContain('k1 has no children');
    await select(0, 'W2');
    lines = await rawKey('z');
    expect(lines.find((l) => l.includes('PA'))).toMatch(/\x1b\[30;46m[^\n]*PA/);
    expect(plain(lines).at(-1)).toBe('what w2 comes after, on screen, in cyan: any key ends');
    await key('z');
  });

  it('a child dropped in WIP brings its parent, and the parent\'s, to the bottom of WIP, unclaimed', async () => {
    await select(0, 'K1');
    await carry(1);
    expect(await until(() => list('active').join(' ') === 'k1 pa gr')).toBe(true);
    expect(list('queued')).toEqual(['k2', 'w2', 'pb', 'k3', 'k4']);
    expect(await until(() => existsSync(join(claims, 'k1')))).toBe(true);
    expect(existsSync(join(claims, 'pa'))).toBe(false);
    expect(existsSync(join(claims, 'gr'))).toBe(false);
  });

  it('a parent dropped in WIP isn\'t claimed; carried out while a child is there, it goes back', async () => {
    await select(0, 'PB');
    expect(await carry(1)).toContain('pb has children: not claimed');
    expect(await until(() => list('active').includes('pb'))).toBe(true);
    expect(existsSync(join(claims, 'pb'))).toBe(false);
    await select(1, 'PB');
    await carry(3);
    expect(await until(() => list('queued').includes('pb'))).toBe(true);
    await select(1, 'PA');
    await carry(1);
    expect(await until(() => list('active').join(' ') === 'k1 gr pa')).toBe(true);
    expect(list('done')).toEqual([]);
  });

  it('its children all in Done, a parent goes to the top of Done, done as a landing is: out of every after', async () => {
    await select(1, 'K1');
    await carry(1);
    await until(() => list('done').includes('k1'));
    expect(list('active')).toContain('pa');
    await select(0, 'K2');
    await carry(2);
    expect(await until(() => list('done').slice(0, 2).join(' ') === 'gr pa')).toBe(true);
    expect(list('done').sort()).toEqual(['gr', 'k1', 'k2', 'pa']);
    expect(list('active')).toEqual([]);
    expect(await until(() => text('w2') === '# W2\n')).toBe(true);
    let lines = await key('r');
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('PA (2/2)')); i++) lines = await key('r');
    expect(lines.some((l) => l.includes('PA (2/2)'))).toBe(true);
  });

  it('a child dropped in Won\'t Do is out of its parent\'s children, which an edit of its front matter and a rename keep, the parent following the new slug', async () => {
    await select(0, 'K3');
    await carry(3);
    expect(await until(() => text('pb') === '---\nchildren: k4\n---\n# PB\n')).toBe(true);
    let lines = await key('r');
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('PB (0/1)')); i++) lines = await key('r');
    expect(lines.some((l) => l.includes('PB (0/1)'))).toBe(true);
    await select(0, 'PB');
    await key('b');
    expect(await until(() => text('pb') === '---\nchildren: k4\nblocked: design\n---\n# PB\n')).toBe(true);
    await select(0, 'K4');
    await key('s');
    for (let i = 0; i < 'k4'.length; i++) await key('\x7f');
    for (const k of 'k5') await key(k);
    await key('\r');
    expect(await until(() => text('pb') === '---\nchildren: k5\nblocked: design\n---\n# PB\n')).toBe(true);
    // Its parent known by its new slug: carried into WIP, it brings pb.
    await select(0, 'K4');
    await carry(1);
    expect(await until(() => list('active').join(' ') === 'k5 pb')).toBe(true);
  });
});
