import { EventEmitter } from 'events';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// The board's model (kanban/bv/model/board.bv), run by opre beside the board's root, over a .kanban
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
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.opre-build|\.scratch/.test(src) });
writeFileSync(join(root, 'kanban', 'columns'), '# status-slug  Column name\ninbox   Inbox\ntodo    To Do   # next\ndone\n');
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
const host = await start([appOf('kanban/bv', { root })], { process: proc });
const [main] = host.roots;
// A condition awaited, for up to 10 s: a loaded machine is slow to answer.
const until = async (check) => {
  for (const end = Date.now() + 10000; Date.now() < end;) { if (await check()) return; await new Promise((r) => setTimeout(r, 20)); }
};
const columns = (id) => host.send(main, { id, op: 'columns', to: './model/board', from: 'c' });

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the board\'s model', () => {
  it('arranges its columns as it comes up: from the columns file, then one per list it doesn\'t name, then the tickets no list holds, newest first; a card is in the first column that lists it', async () => {
    await until(async () => { const cs = (await columns('n')).re[0]; return cs.length === 5 && cs[4][0].cards.length === 3; });
    expect(await host.send(main, { id: '2', op: 'columns', to: './model/board', from: 'c' })).toEqual({
      id: '2',
      re: [[
        [{ slug: 'inbox', name: 'Inbox', cards: ['alpha', 'beta'] }],
        [{ slug: 'todo', name: 'To Do', cards: ['gamma'] }],
        [{ slug: 'done', name: 'done', cards: [] }],
        [{ slug: 'odd', name: '?odd', cards: ['delta'] }],
        [{ slug: '(unfiled)', name: '(unfiled)', cards: ['also', 'new', 'old'] }],
      ]],
      ty: [['%t', 'List', [':Column']]],
      to: 'c',
    });
  });

  it('place moves a card to a column, at a row of it: out of the list that held it, into that column\'s', async () => {
    expect(await host.send(main, { id: '1', op: [['beta', 'todo', 1], 'place!'], ty: [['Text', 'Text', 'Integer']], to: './model/board', from: 'c' }))
      .toEqual({ id: '1', re: ['#<:>'], ty: ['*'], to: 'c' });
    expect(readFileSync(join(lists, 'inbox'), 'utf8')).toBe('alpha\n');
    expect(readFileSync(join(lists, 'todo'), 'utf8')).toBe('gamma\nbeta\nalpha\n');
    expect(await columns('2')).toEqual({
      id: '2',
      re: [[
        [{ slug: 'inbox', name: 'Inbox', cards: ['alpha'] }],
        [{ slug: 'todo', name: 'To Do', cards: ['gamma', 'beta'] }],
        [{ slug: 'done', name: 'done', cards: [] }],
        [{ slug: 'odd', name: '?odd', cards: ['delta'] }],
        [{ slug: '(unfiled)', name: '(unfiled)', cards: ['also', 'new', 'old'] }],
      ]],
      ty: [['%t', 'List', [':Column']]],
      to: 'c',
    });
  });

  it('it arranges again as a list changes on disk; a list the columns file doesn\'t name, emptied, has no column', async () => {
    writeFileSync(join(lists, 'done'), 'delta\n');
    writeFileSync(join(lists, 'odd'), '');
    const done = async () => (await columns('n')).re[0][2][0].cards;
    await until(async () => (await done()).length === 1);
    expect(await columns('1')).toEqual({
      id: '1',
      re: [[
        [{ slug: 'inbox', name: 'Inbox', cards: ['alpha'] }],
        [{ slug: 'todo', name: 'To Do', cards: ['gamma', 'beta'] }],
        [{ slug: 'done', name: 'done', cards: ['delta'] }],
        [{ slug: '(unfiled)', name: '(unfiled)', cards: ['also', 'new', 'old'] }],
      ]],
      ty: [['%t', 'List', [':Column']]],
      to: 'c',
    });
  });

  it('it arranges again as a ticket comes or goes; with none unfiled, that column goes', async () => {
    const last = async () => { const cs = (await columns('n')).re[0]; return cs[cs.length - 1][0]; };
    writeFileSync(join(tickets, 'newest.md'), '---\ncreated: 2026-12-02\n---\n# Newest\n');
    await until(async () => (await last()).cards.length === 4);
    expect(await last()).toEqual({ slug: '(unfiled)', name: '(unfiled)', cards: ['newest', 'also', 'new', 'old'] });
    for (const s of ['newest', 'also', 'new', 'old']) rmSync(join(tickets, `${s}.md`));
    await until(async () => (await last()).slug === 'done');
    expect(await last()).toEqual({ slug: 'done', name: 'done', cards: ['delta'] });
  });

  it('a card placed in a long list leaves the list it came from: both lists\' changes are kept, the slow one\'s not writing back the other\'s', async () => {
    const many = Array.from({ length: 400 }, (_, i) => `d${i}`);
    writeFileSync(join(lists, 'done'), `${many.join('\n')}\n`);
    const done = async () => (await columns('n')).re[0][2][0].cards;
    await until(async () => (await done()).length === 400);
    await host.send(main, { id: '1', op: [['gamma', 'done', 0], 'place!'], ty: [['Text', 'Text', 'Integer']], to: './model/board', from: 'c' });
    await until(async () => (await done()).length === 401);
    const cs = (await columns('2')).re[0];
    expect([cs[1][0], cs[2][0].cards.slice(0, 2)]).toEqual([{ slug: 'todo', name: 'To Do', cards: ['beta'] }, ['gamma', 'd0']]);
  });
});
