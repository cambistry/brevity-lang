import { EventEmitter } from 'events';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// A ticket's children on the board (kanban/bv/model/board.bv's `settle_parents!`, the count in
// __main__.bv's `cardOf`): run by wire over a .kanban of its own on a stand-in terminal, this
// station named by BREVITY_STATION. Pa's steps are k1 and k2, gr's is pa, w2 comes after pa; pb's
// are k3 and k4, um has none yet; w3, in Nope, comes after k1, k2, pa and a slug with no ticket. A reversed run (the cursor) shows as «…»; the rest of the styling is dropped.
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
writeFileSync(join(lists, 'queued'), 'pa\nk1\nk2\ngr\nw2\npb\nk3\nk4\num\n');
writeFileSync(join(lists, 'active'), '');
writeFileSync(join(lists, 'done'), '');
writeFileSync(join(lists, 'nope'), 'w3\n');
const front = { pa: 'children: k1, k2', gr: 'children: pa', w2: 'after: pa', pb: 'children: k3, k4', um: 'children:' };
for (const s of ['pa', 'k1', 'k2', 'gr', 'w2', 'pb', 'k3', 'k4', 'um']) {
  writeFileSync(join(tickets, `${s}.md`), `${front[s] ? `---\n${front[s]}\n---\n` : ''}# ${s.toUpperCase()}\n`);
}
writeFileSync(join(tickets, 'w3.md'), '---\ncreated: 2026-12-01\nblocked: paused\nafter: gone, pa, k2, k1\n---\n# W3\n\nIts body.\n');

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
  it('a parent\'s card has its title in italics and ends with its count, bold: of its children, those in Done', async () => {
    let lines = await rawScreen();
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('(0/2)')); i++) lines = await rawScreen();
    expect(lines.find((l) => l.includes('PA'))).toMatch(/\x1b\[3mPA\x1b\[23m \x1b\[1m\(0\/2\)\x1b\[22m/);
    expect(lines.find((l) => l.includes('K1'))).not.toContain('\x1b[3m');
    expect(plain(lines).find((l) => l.includes('GR'))).toMatch(/- GR \(0\/1\)$/);
  });

  it('a child\'s card ends with ⤴, after its count if it\'s a parent too, and so does its title in the ticket view; no other\'s does', async () => {
    let lines = await screen();
    for (let i = 0; i < 20 && !lines.some((l) => l.includes('⤴')); i++) lines = await key('[');
    const card = (title) => lines.find((l) => l.includes(` ${title}`));
    expect(card('K1')).toMatch(/- K1 ⤴$/);
    expect(card('PA')).toMatch(/- PA \(0\/2\) ⤴/);
    expect(card('GR')).toMatch(/- GR \(0\/1\)$/);
    expect(card('W2')).toMatch(/! W2$/);
    await select(0, 'K1');
    expect((await key('\r'))[0]).toMatch(/ K1 ⤴$/);
    await key('\x1b');
    await select(0, 'GR');
    expect((await key('\r'))[0]).toMatch(/ GR$/);
    await key('\x1b');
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
    expect((await key('w')).at(-1)).not.toMatch(/comes after|'s children|in cyan/);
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
    expect(list('queued')).toEqual(['k2', 'w2', 'pb', 'k3', 'k4', 'um']);
    expect(await until(() => existsSync(join(claims, 'k1')))).toBe(true);
    expect(existsSync(join(claims, 'pa'))).toBe(false);
    expect(existsSync(join(claims, 'gr'))).toBe(false);
  });

  it('x and z end each column\'s header with how many of its cards they highlight, in the same cyan; none, none', async () => {
    await select(1, 'PA');
    const heads = (lines) => lines[0].replace('\x1b[H', '').split(/   (?=\x1b\[1)/);
    let [queued, active, done] = heads(await rawKey('x'));
    expect(queued).toMatch(/^\x1b\[1m Queued 6 +\x1b\[0m\x1b\[30;46m 1 \x1b\[0m/);
    expect(active).toMatch(/^\x1b\[1;7m Active 2 \/ 3 +\x1b\[0m\x1b\[30;46m 1 \x1b\[0m/);
    expect(done).toMatch(/^\x1b\[1m Done 0 +\x1b\[0m$/);
    expect((await rawKey('x'))[0]).not.toContain('\x1b[30;46m');
    await select(0, 'W2');
    [queued, active] = heads(await rawKey('z'));
    expect(queued).not.toContain('\x1b[30;46m');
    expect(active).toMatch(/\x1b\[30;46m 1 \x1b\[0m/);
    await key('z');
  });

  it('the ticket view lists its children, and what it comes after, each with its column and in the board\'s order, above its body; its created date only beside its column', async () => {
    await select(1, 'PA');
    let lines = await key('\r');
    expect(lines[1]).toBe(' Active  ·  pa.md');
    expect(lines[2]).toMatch(/^─+$/);
    expect(lines.slice(3, 8)).toEqual([' children (0/2):', '   k2  ·  Queued', '   k1  ·  Active', '', ' (no description)']);
    await key('\x1b');
    await select(3, 'W3');
    lines = await key('\r');
    expect(lines.slice(1, 3)).toEqual([' Nope  ·  2026-12-01  ·  w3.md', ' blocked: paused']);
    expect(lines.slice(4, 11)).toEqual([' after:', '   k2  ·  Queued', '   k1  ·  Active', '   pa  ·  Active', '   gone  ·  no ticket', '', ' Its body.']);
    await key('\x1b');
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

  // Now k5 and pb are in Active, pa and gr in Done.
  it('u adds a ticket to a parent chosen from the open ones, an empty one too, never itself nor one under it; u again takes it out once confirmed, the parent keeping its field', async () => {
    await select(0, 'W2');
    let lines = await key('u');
    const from = lines.findIndex((l) => l.startsWith('─── Add w2 to ─'));
    expect(lines.slice(from + 1)).toEqual(['« UM (0/0)  ·  Queued  ·  um', ' PB (0/1)  ·  Active  ·  pb', '1/2  up/down choose  enter add  esc cancel']);
    expect((await key('\x1b')).some((l) => l.includes('Add w2'))).toBe(false);
    await key('u');
    await key('\r');
    expect(await until(() => text('um') === '---\nchildren: w2\n---\n# UM\n')).toBe(true);
    expect((await key('u')).at(-1)).toBe('Take w2 out of um? (y/n)');
    await key('n');
    expect(text('um')).toBe('---\nchildren: w2\n---\n# UM\n');
    await key('u');
    await key('y');
    expect(await until(() => text('um') === '---\nchildren:\n---\n# UM\n')).toBe(true);
    await select(1, 'PB');
    lines = await key('u');
    expect(lines.slice(-2)).toEqual(['« UM (0/0)  ·  Queued  ·  um', '1/1  up/down choose  enter add  esc cancel']);
    await key('\x1b');
  });

  it('u in the ticket view does the same, staying in it', async () => {
    await select(0, 'W2');
    await key('\r');
    await key('u');
    await key('\x1b[B');
    let lines = await key('\r');
    expect(await until(() => text('pb') === '---\nchildren: k5, w2\nblocked: design\n---\n# PB\n')).toBe(true);
    expect(lines[1]).toBe(' Queued  ·  w2.md');
    lines = await key('u');
    expect(lines.at(-1)).toBe('Take w2 out of pb? (y/n)');
    lines = await key('y');
    expect(await until(() => text('pb') === '---\nchildren: k5\nblocked: design\n---\n# PB\n')).toBe(true);
    expect(lines[1]).toBe(' Queued  ·  w2.md');
    await key('\x1b');
  });

  it('p makes a ticket a parent, an empty children field that gives its card italics and a count, and takes it back, asking first when it lists any; in the ticket view too', async () => {
    const card = async (title, count) => {
      let l = '';
      for (let i = 0; i < 20 && !l.includes(count); i++) l = (await rawKey('[')).find((x) => x.includes(title)) ?? '';
      return l;
    };
    await select(0, 'W2');
    await key('p');
    expect(await until(() => text('w2') === '---\nchildren:\n---\n# W2\n')).toBe(true);
    expect(await card('W2', '(0/0)')).toMatch(/\x1b\[3mW2\x1b\[23m \x1b\[1m\(0\/0\)/);
    await select(0, 'W2');
    await key('p');
    expect(await until(() => text('w2') === '# W2\n')).toBe(true);
    await select(1, 'PB');
    await key('\r');
    expect((await key('p')).at(-1)).toBe("Drop pb's children (k5)? (y/n)");
    await key('n');
    expect(text('pb')).toBe('---\nchildren: k5\nblocked: design\n---\n# PB\n');
    await key('p');
    await key('y');
    expect(await until(() => text('pb') === '---\nblocked: design\n---\n# PB\n')).toBe(true);
    await key('\x1b');
  });
});
