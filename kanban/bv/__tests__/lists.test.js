import { EventEmitter } from 'events';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// The board's lists actor (kanban/bv/model/lists.bv), run by plover beside the board's root, over a
// .kanban and a columns file of its own: each message to it whole, and its reply whole.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-lists-'));
const app = join(root, 'kanban', 'bv');
const lists = join(root, '.kanban', 'lists');
mkdirSync(app, { recursive: true });
mkdirSync(lists, { recursive: true });
mkdirSync(join(root, '.kanban', 'tickets'), { recursive: true });
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.plover-build|\.scratch/.test(src) });
writeFileSync(join(root, '.kanban', 'columns'), '# status-slug  Column name\ninbox   Inbox\n\ntodo    To Do   # next\n');
writeFileSync(join(lists, 'inbox'), 'alpha\n\nbeta\n');
writeFileSync(join(lists, 'todo'), '');

// The board's view takes a terminal when it starts: a stand-in here, never the test's own.
const stdin = Object.assign(new EventEmitter(), { setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 80, rows: 24, write: () => true });
const proc = { env: {}, stdin, stdout, on() {}, exit() {} };
const host = await start([appOf('kanban/bv', { root })], { args: [join(root, '.kanban')], process: proc });
const [main] = host.roots;
// A condition awaited, for up to 10 s: a loaded machine is slow to answer.
const until = async (check) => {
  for (const end = Date.now() + 10000; Date.now() < end;) { if (await check()) return; await new Promise((r) => setTimeout(r, 20)); }
};

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the board\'s lists', () => {
  it('names the statuses that have a list', async () => {
    expect(await host.send(main, { id: '1', op: 'statuses', to: './model/lists', fr: 'c' }))
      .toEqual({ id: '1', re: ['inbox', 'todo'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' });
  });

  it('reads a status\'s cards in order, its blank lines dropped; none for a status with no list', async () => {
    expect(await host.send(main, { id: '1', op: { cards: 'inbox' }, ty: 'Text', to: './model/lists', fr: 'c' }))
      .toEqual({ id: '1', re: ['alpha', 'beta'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' });
    expect(await host.send(main, { id: '2', op: { cards: 'todo' }, ty: 'Text', to: './model/lists', fr: 'c' }))
      .toEqual({ id: '2', re: [], ty: ['%t', 'List'], to: 'c' });
    expect(await host.send(main, { id: '3', op: { cards: 'review' }, ty: 'Text', to: './model/lists', fr: 'c' }))
      .toEqual({ id: '3', re: [], ty: ['%t', 'List'], to: 'c' });
  });

  it('writes a status\'s list whole, one slug per line, making a list that wasn\'t there', async () => {
    expect(await host.send(main, { id: '1', op: { 'set_cards!': ['todo', ['beta', 'gamma']] }, ty: ['Text', ['%t', 'List', ['Text', 'Text']]], to: './model/lists', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(join(lists, 'todo'), 'utf8')).toBe('beta\ngamma\n');
    expect(await host.send(main, { id: '2', op: { 'set_cards!': ['review', 'alpha'] }, ty: ['Text', ['%t', 'List', 'Text']], to: './model/lists', fr: 'c' }))
      .toEqual({ id: '2', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(join(lists, 'review'), 'utf8')).toBe('alpha\n');
    expect(await host.send(main, { id: '3', op: { 'set_cards!': ['inbox', []] }, ty: ['Text', ['%t', 'List']], to: './model/lists', fr: 'c' }))
      .toEqual({ id: '3', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(join(lists, 'inbox'), 'utf8')).toBe('');
  });

  it('place takes a card out of every list that holds it, and puts it in a status\'s list at a row', async () => {
    writeFileSync(join(lists, 'inbox'), 'alpha\nbeta\n');
    writeFileSync(join(lists, 'todo'), 'gamma\nalpha\ndelta\n');
    expect(await host.send(main, { id: '1', op: { 'place!': ['alpha', 'review', 0] }, ty: ['Text', 'Text', 'Integer'], to: './model/lists', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(join(lists, 'inbox'), 'utf8')).toBe('beta\n');
    expect(readFileSync(join(lists, 'todo'), 'utf8')).toBe('gamma\ndelta\n');
    expect(readFileSync(join(lists, 'review'), 'utf8')).toBe('alpha\n');
    // Within its own list, to a row of it; a row past the end is the end.
    expect(await host.send(main, { id: '2', op: { 'place!': ['gamma', 'todo', 9] }, ty: ['Text', 'Text', 'Integer'], to: './model/lists', fr: 'c' }))
      .toEqual({ id: '2', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(join(lists, 'todo'), 'utf8')).toBe('delta\ngamma\n');
    writeFileSync(join(lists, 'inbox'), '');
  });

  it('remove takes a card out of every list that holds it', async () => {
    writeFileSync(join(lists, 'inbox'), 'alpha\nbeta\n');
    writeFileSync(join(lists, 'todo'), 'beta\ngamma\n');
    expect(await host.send(main, { id: '1', op: { 'remove!': 'beta' }, ty: 'Text', to: './model/lists', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    expect([readFileSync(join(lists, 'inbox'), 'utf8'), readFileSync(join(lists, 'todo'), 'utf8')]).toEqual(['alpha\n', 'gamma\n']);
    writeFileSync(join(lists, 'inbox'), '');
    writeFileSync(join(lists, 'todo'), 'delta\ngamma\n');
  });

  it('reads a line written as a path on main as its slug, drops a line that is neither, and writes slugs back', async () => {
    writeFileSync(join(lists, 'done'), 'kanban/tickets/eta.md\nkanban/finished/theta.md\nNot a slug!\niota\n');
    expect(await host.send(main, { id: '1', op: { cards: 'done' }, ty: 'Text', to: './model/lists', fr: 'c' }))
      .toEqual({ id: '1', re: ['eta', 'theta', 'iota'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c' });
    expect(await host.send(main, { id: '2', op: { 'place!': ['kappa', 'done', 0] }, ty: ['Text', 'Text', 'Integer'], to: './model/lists', fr: 'c' }))
      .toEqual({ id: '2', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(join(lists, 'done'), 'utf8')).toBe('kappa\neta\ntheta\niota\n');
    rmSync(join(lists, 'done'));
  });

  it('reads the columns file\'s lines, its comments and blanks dropped', async () => {
    expect(await host.send(main, { id: '1', op: 'columns', to: './model/lists', fr: 'c' }))
      .toEqual({ id: '1', re: ['inbox   Inbox', 'todo    To Do'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' });
  });

  it('it counts each change to a list, on disk or through it', async () => {
    const changes = async () => Number((await host.send(main, { id: 'n', op: '$get', to: './model/lists:changes', fr: 'c' })).re);
    // The count once it has held still for 300 ms: a disk write's watch event comes on the file
    // system's time, so the earlier tests' writes can still be arriving.
    const settled = async () => {
      let last = await changes();
      for (let still = 0; still < 300; still += 20) {
        await new Promise((r) => setTimeout(r, 20));
        const now = await changes();
        if (now !== last) { last = now; still = -20; }
      }
      return last;
    };
    const before = await settled();
    writeFileSync(join(lists, 'inbox'), 'delta\n');
    await until(async () => (await changes()) > before);
    expect(await settled()).toBe(before + 1);
    expect(await host.send(main, { id: '1', op: { cards: 'inbox' }, ty: 'Text', to: './model/lists', fr: 'c' }))
      .toEqual({ id: '1', re: 'delta', ty: ['%t', 'List', 'Text'], to: 'c' });
  });

  it('counts a change to the columns file, and reads it as it is now', async () => {
    const changes = async () => Number((await host.send(main, { id: 'n', op: '$get', to: './model/lists:changes', fr: 'c' })).re);
    const before = await changes();
    writeFileSync(join(root, '.kanban', 'columns'), 'inbox   Inbox\ntodo    To Do\ndone    Done\n');
    for (const end = Date.now() + 10000; Date.now() < end && (await changes()) === before;) await new Promise((r) => setTimeout(r, 20));
    expect(await changes()).toBeGreaterThan(before);
    expect(await host.send(main, { id: '1', op: 'columns', to: './model/lists', fr: 'c' }))
      .toEqual({ id: '1', re: ['inbox   Inbox', 'todo    To Do', 'done    Done'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c' });
  });
});
