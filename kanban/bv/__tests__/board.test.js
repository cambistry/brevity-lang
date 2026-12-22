import { EventEmitter } from 'events';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// The board's model (kanban/bv/model/board.bv), run by plover beside the board's root, over a .kanban
// and a columns file of its own: each message to it whole, and its reply whole.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-model-'));
const app = join(root, 'kanban', 'bv');
const lists = join(root, '.kanban', 'lists');
const tickets = join(root, '.kanban', 'tickets');
mkdirSync(app, { recursive: true });
mkdirSync(lists, { recursive: true });
mkdirSync(tickets, { recursive: true });
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.plover-build|\.scratch/.test(src) });
writeFileSync(join(root, '.kanban', 'columns'), '# status-slug  Column name\n*       Inbox\ntodo    To Do   # next\ndone\n');
writeFileSync(join(lists, 'inbox'), 'alpha\nbeta\n');
writeFileSync(join(lists, 'todo'), 'gamma\nalpha\n');
writeFileSync(join(lists, 'odd'), 'delta\n');
for (const s of ['alpha', 'beta', 'gamma', 'delta']) writeFileSync(join(tickets, `${s}.md`), `# ${s}\n`);
writeFileSync(join(tickets, 'old.md'), '---\ncreated: 2026-11-30\n---\n# Old\n');
writeFileSync(join(tickets, 'new.md'), '---\ncreated: 2026-12-01\n---\n# New\n');
writeFileSync(join(tickets, 'also.md'), '---\ncreated: 2026-12-01\n---\n# Also\n');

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
const columns = (id) => host.send(main, { id, op: 'columns', to: './model/board', fr: 'c' });

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the board\'s model', () => {
  it('arranges its columns as it comes up: from the columns file, then one per list it doesn\'t name; a card is in the first column that lists it, and Inbox holds the tickets no other list holds, newest first', async () => {
    await until(async () => { const cs = (await columns('n')).re; return cs.length === 4 && cs[0].cards.length === 4; });
    expect(await host.send(main, { id: '2', op: 'columns', to: './model/board', fr: 'c' })).toEqual({
      id: '2',
      re: [
        { slug: 'inbox', name: 'Inbox', cards: ['also', 'new', 'old', 'beta'] },
        { slug: 'todo', name: 'To Do', cards: ['gamma', 'alpha'] },
        { slug: 'done', name: 'done', cards: [] },
        { slug: 'odd', name: '?odd', cards: ['delta'] },
      ],
      ty: ['%t', 'List', [':Column', ':Column', ':Column', ':Column']],
      to: 'c',
    });
  });

  it('place moves a card to a column, at a row of it: out of the list that held it, into that column\'s', async () => {
    expect(await host.send(main, { id: '1', op: { 'place!': ['beta', 'todo', 1] }, ty: ['Text', 'Text', 'Integer'], to: './model/board', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(join(lists, 'inbox'), 'utf8')).toBe('alpha\n');
    expect(readFileSync(join(lists, 'todo'), 'utf8')).toBe('gamma\nbeta\nalpha\n');
    expect(await columns('2')).toEqual({
      id: '2',
      re: [
        { slug: 'inbox', name: 'Inbox', cards: ['also', 'new', 'old'] },
        { slug: 'todo', name: 'To Do', cards: ['gamma', 'beta', 'alpha'] },
        { slug: 'done', name: 'done', cards: [] },
        { slug: 'odd', name: '?odd', cards: ['delta'] },
      ],
      ty: ['%t', 'List', [':Column', ':Column', ':Column', ':Column']],
      to: 'c',
    });
  });

  it('it arranges again as a list changes on disk; a list the columns file doesn\'t name, emptied, has no column', async () => {
    writeFileSync(join(lists, 'done'), 'delta\n');
    writeFileSync(join(lists, 'odd'), '');
    const done = async () => (await columns('n')).re[2].cards;
    await until(async () => (await done()).length === 1);
    expect(await columns('1')).toEqual({
      id: '1',
      re: [
        { slug: 'inbox', name: 'Inbox', cards: ['also', 'new', 'old'] },
        { slug: 'todo', name: 'To Do', cards: ['gamma', 'beta', 'alpha'] },
        { slug: 'done', name: 'done', cards: ['delta'] },
      ],
      ty: ['%t', 'List', [':Column', ':Column', ':Column']],
      to: 'c',
    });
  });

  it('it arranges again as a ticket comes or goes: Inbox has it by its date', async () => {
    const inbox = async () => (await columns('n')).re[0];
    writeFileSync(join(tickets, 'newest.md'), '---\ncreated: 2026-12-02\n---\n# Newest\n');
    await until(async () => (await inbox()).cards.length === 4);
    expect(await inbox()).toEqual({ slug: 'inbox', name: 'Inbox', cards: ['newest', 'also', 'new', 'old'] });
    for (const s of ['newest', 'also', 'new', 'old']) rmSync(join(tickets, `${s}.md`));
    await until(async () => (await inbox()).cards.length === 0);
    expect(await inbox()).toEqual({ slug: 'inbox', name: 'Inbox', cards: [] });
  });

  it('a card placed in a long list leaves the list it came from: both lists\' changes are kept, the slow one\'s not writing back the other\'s', async () => {
    const many = Array.from({ length: 400 }, (_, i) => `d${i}`);
    writeFileSync(join(lists, 'done'), `${many.join('\n')}\n`);
    const done = async () => (await columns('n')).re[2].cards;
    await until(async () => (await done()).length === 400);
    await host.send(main, { id: '1', op: { 'place!': ['gamma', 'done', 0] }, ty: ['Text', 'Text', 'Integer'], to: './model/board', fr: 'c' });
    await until(async () => (await done()).length === 401);
    const cs = (await columns('2')).re;
    expect([cs[1], cs[2].cards.slice(0, 2)]).toEqual([{ slug: 'todo', name: 'To Do', cards: ['beta', 'alpha'] }, ['gamma', 'd0']]);
  });

  it('a card placed in Inbox is out of every list: Inbox has it by its date', async () => {
    await host.send(main, { id: '1', op: { 'place!': ['alpha', 'inbox', 0] }, ty: ['Text', 'Text', 'Integer'], to: './model/board', fr: 'c' });
    expect(readFileSync(join(lists, 'todo'), 'utf8')).toBe('beta\n');
    expect(readFileSync(join(lists, 'inbox'), 'utf8')).toBe('');
    // Undated, by slug: \`delta\`'s list went with the long one above.
    await until(async () => (await columns('n')).re[0].cards.length === 2);
    expect((await columns('2')).re[0]).toEqual({ slug: 'inbox', name: 'Inbox', cards: ['alpha', 'delta'] });
  });
});
