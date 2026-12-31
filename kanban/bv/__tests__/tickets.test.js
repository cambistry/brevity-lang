import { EventEmitter } from 'events';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// The board's tickets actor (kanban/bv/model/tickets.bv), run by wire beside the board's root, over a
// .kanban of its own: each message to it whole, and its reply whole.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-tickets-'));
const app = join(root, 'kanban', 'bv');
const tickets = join(root, '.kanban', 'tickets');
mkdirSync(app, { recursive: true });
mkdirSync(tickets, { recursive: true });
mkdirSync(join(root, '.kanban', 'lists'), { recursive: true });
writeFileSync(join(root, '.kanban', 'columns'), '');
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.wire-build|\.scratch/.test(src) });
writeFileSync(join(tickets, 'alpha.md'), '---\ncreated: 2026-11-30\nstatus: review\ncommit: https://github.com/o/r/commit/a1\nbranch: t/alpha\n---\n# Alpha\n\nThe first.\n');
writeFileSync(join(tickets, 'beta.md'), 'C# notes come first\n\n# Beta\n');

const pushed = [];
// The board's view takes a terminal when it starts: a stand-in here, never the test's own.
const stdin = Object.assign(new EventEmitter(), { setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 80, rows: 24, write: () => true });
const proc = { env: {}, stdin, stdout, on() {}, exit() {} };
const host = await start([appOf('kanban/bv', { root })], { args: [join(root, '.kanban')], external: (m) => pushed.push(m), process: proc });
const [main] = host.roots;
// A condition awaited, for up to 10 s: a loaded machine is slow to answer.
const until = async (check) => {
  for (const end = Date.now() + 10000; Date.now() < end;) { if (await check()) return; await new Promise((r) => setTimeout(r, 20)); }
};

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

// A List of Text's tag: its elements' types by position; a List of one is that element.
const texts = (xs) => ['%t', 'List', ...(xs.length === 0 ? [] : [xs.length === 1 ? 'Text' : xs.map(() => 'Text')])];
const tickets_ = (id, slugs) => host.send(main, { id, op: { tickets: slugs.length === 1 ? slugs[0] : slugs }, ty: texts(slugs), to: './model/tickets', fr: 'c' });
const unfiled = (id) => host.send(main, { id, op: { unfiled: [] }, ty: ['%t', 'List'], to: './model/tickets', fr: 'c' });

describe('the board\'s tickets', () => {
  it('reads the tickets asked for from their files: a title is its heading, the first line `# …`; a slug with no file has none', async () => {
    expect(await tickets_('1', ['alpha', 'beta', 'nope'])).toEqual({
      id: '1',
      re: [
        { slug: 'alpha', title: 'Alpha', created: '2026-11-30', rejected: false, commit: 'https://github.com/o/r/commit/a1', branch: 't/alpha', blocked: '', after: '', assigned: '', parent: false, children: '' },
        { slug: 'beta', title: 'Beta', created: '', rejected: false, commit: '', branch: '', blocked: '', after: '', assigned: '', parent: false, children: '' },
        { slug: 'nope', title: '', created: '', rejected: false, commit: '', branch: '', blocked: '', after: '', assigned: '', parent: false, children: '' },
      ],
      ty: ['%t', 'List', [':Ticket', ':Ticket', ':Ticket']],
      to: 'c',
    });
  });

  it('lists the tickets no list holds, newest first, those of one day by slug', async () => {
    await until(async () => (await unfiled('n')).re.length === 2);
    expect(await unfiled('1')).toEqual({ id: '1', re: ['alpha', 'beta'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' });
  });

  // The columns are the board's (its arrange fills them, its view sets their windows); this
  // one's are the test's, and every other column is left with no cards.
  it('shows the tickets in a column\'s window, and reads no other: a ticket outside it changing tells no one', async () => {
    const pulled = (id) => pushed.filter((m) => m.id === id);
    // The board's own arrange first, which fills every column (no view paints here: its
    // terminal is no TTY, so no window is open).
    await until(async () => (await host.send(main, { id: 'w', op: 'columns', to: './model/board', fr: 'c' })).re.length > 0);
    expect(await host.send(main, { id: '1', op: { 'fill!': ['t', ['alpha', 'beta']] }, ty: [['%t', 'List', 'Text'], ['%t', 'List', ['%t', 'List', ['Text', 'Text']]]], to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    expect(await host.send(main, { id: '2', op: { 'window!': ['t', 1, 1] }, ty: ['Text', 'Integer', 'Integer'], to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '2', re: '#<:>', ty: '*', to: 'c' });
    expect(await host.send(main, { id: 'S', op: '$sub', to: './model/tickets:shown', fr: 'c' })).toEqual({
      id: 'S',
      re: { slug: 'beta', title: 'Beta', created: '', rejected: false, commit: '', branch: '', blocked: '', after: '', assigned: '', parent: false, children: '' },
      ty: ['%t', 'List', ':Ticket'],
      to: 'c',
      fr: ':shown',
    });
    const alpha = readFileSync(join(tickets, 'alpha.md'), 'utf8');
    const beta = readFileSync(join(tickets, 'beta.md'), 'utf8');
    writeFileSync(join(tickets, 'alpha.md'), alpha.replace('# Alpha', '# Alpha, unseen'));
    writeFileSync(join(tickets, 'beta.md'), '# Beta, seen\n');
    await until(async () => pulled('S').length > 0);
    expect(pulled('S')).toEqual([{
      id: 'S',
      re: { slug: 'beta', title: 'Beta, seen', created: '', rejected: false, commit: '', branch: '', blocked: '', after: '', assigned: '', parent: false, children: '' },
      ty: ['%t', 'List', ':Ticket'],
      to: 'c',
      fr: ':shown',
    }]);
    writeFileSync(join(tickets, 'alpha.md'), alpha);
    writeFileSync(join(tickets, 'beta.md'), beta);
    await until(async () => pulled('S').length > 1);
    expect(pulled('S').at(-1).re).toEqual({ slug: 'beta', title: 'Beta', created: '', rejected: false, commit: '', branch: '', blocked: '', after: '', assigned: '', parent: false, children: '' });
  });

  it('under a filter, shows every card\'s ticket whose slug or title holds each word', async () => {
    expect(await host.send(main, { id: '1', op: { 'filter!': 'ALP' }, ty: 'Text', to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    // One shown is a List of one: that Ticket, its wire form.
    expect((await host.send(main, { id: '2', op: 'shown', to: './model/tickets', fr: 'c' })).re).toEqual(expect.objectContaining({ slug: 'alpha' }));
    await host.send(main, { id: '3', op: { 'filter!': '' }, ty: 'Text', to: './model/tickets', fr: 'c' });
    expect((await host.send(main, { id: '4', op: 'shown', to: './model/tickets', fr: 'c' })).re).toEqual(expect.objectContaining({ slug: 'beta' }));
  });

  it('reads a ticket\'s body, without its front matter', async () => {
    expect(await host.send(main, { id: '1', op: { body: 'alpha' }, ty: 'Text', to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '1', re: '# Alpha\n\nThe first.\n', ty: 'Text', to: 'c' });
  });

  it('set_body writes the body and keeps the front matter as it is written', async () => {
    expect(await host.send(main, { id: '1', op: { 'set_body!': ['alpha', '# Alpha\n\nEdited.\n'] }, ty: ['Text', 'Text'], to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '1', re: '#<:>', ty: '*', to: 'c' });
    expect(readFileSync(join(tickets, 'alpha.md'), 'utf8')).toBe('---\ncreated: 2026-11-30\nstatus: review\ncommit: https://github.com/o/r/commit/a1\nbranch: t/alpha\n---\n# Alpha\n\nEdited.\n');
  });

  it('create writes a new ticket\'s file, and refuses a slug that has one', async () => {
    expect(await host.send(main, { id: '1', op: { 'create!': ['gamma', 'Gamma', '2026-12-01'] }, ty: ['Text', 'Text', 'Text'], to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '1', re: 'ok', ty: 'Text', to: 'c' });
    // Its date alone: its column is its list's.
    expect(readFileSync(join(tickets, 'gamma.md'), 'utf8')).toBe('---\ncreated: 2026-12-01\n---\n# Gamma\n');
    expect(await host.send(main, { id: '2', op: { 'create!': ['gamma', 'Other', '2026-12-02'] }, ty: ['Text', 'Text', 'Text'], to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '2', re: 'conflict', ty: 'Text', to: 'c' });
    expect(readFileSync(join(tickets, 'gamma.md'), 'utf8')).toBe('---\ncreated: 2026-12-01\n---\n# Gamma\n');
  });

  it('it is current with the files: one added on disk, one retitled', async () => {
    const titles = async () => (await tickets_('t', ['alpha', 'beta', 'delta', 'gamma'])).re.map((t) => t.title);
    writeFileSync(join(tickets, 'delta.md'), '# Delta\n');
    await until(async () => (await titles()).includes('Delta'));
    expect(await titles()).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma']);
    writeFileSync(join(tickets, 'beta.md'), '# Beta, renamed\n');
    await until(async () => (await titles()).includes('Beta, renamed'));
    expect(await titles()).toEqual(['Alpha', 'Beta, renamed', 'Delta', 'Gamma']);
  });

  it('stays current through files added and deleted as it lists them: every ticket listed, none twice, none missing', async () => {
    const slugs = async () => (await unfiled('s')).re;
    // Rounds of files added and some deleted, a few milliseconds apart: each round's listing
    // arrives while the last one's is still being read.
    const names = Array.from({ length: 60 }, (_, i) => `churn-${String(i).padStart(2, '0')}`);
    for (let r = 0; r < 6; r++) {
      const round = names.slice(r * 10, r * 10 + 10);
      for (const n of round) writeFileSync(join(tickets, `${n}.md`), `# ${n}\n`);
      await new Promise((ok) => setTimeout(ok, 5));
      for (const n of round.filter((_, i) => i % 3 === 0)) rmSync(join(tickets, `${n}.md`));
      await new Promise((ok) => setTimeout(ok, 5));
    }
    const kept = names.filter((_, i) => i % 10 % 3 !== 0);
    await until(async () => (await slugs()).filter((s) => s.startsWith('churn-')).join() === kept.join());
    expect(await unfiled('1')).toEqual({ id: '1', re: ['gamma', 'alpha', 'beta', ...kept, 'delta'], ty: texts(['gamma', 'alpha', 'beta', ...kept, 'delta']), to: 'c' });
    for (const n of kept) rmSync(join(tickets, `${n}.md`));
    await until(async () => !(await slugs()).some((s) => s.startsWith('churn-')));
    expect(await slugs()).toEqual(['gamma', 'alpha', 'beta', 'delta']);
  });

  it('make writes a ticket from a title and its date: listed, and read, as its file is', async () => {
    expect(await host.send(main, { id: '1', op: { 'make!': ['Epsilon', '2026-12-04'] }, ty: ['Text', 'Text'], to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '1', re: 'epsilon', ty: 'Text', to: 'c' });
    await until(async () => (await unfiled('n')).re.includes('epsilon'));
    expect(await unfiled('2')).toEqual({ id: '2', re: ['epsilon', 'gamma', 'alpha', 'beta', 'delta'], ty: texts(['epsilon', 'gamma', 'alpha', 'beta', 'delta']), to: 'c' });
    expect(await tickets_('3', ['epsilon'])).toEqual({
      id: '3', re: { slug: 'epsilon', title: 'Epsilon', created: '2026-12-04', rejected: false, commit: '', branch: '', blocked: '', after: '', assigned: '', parent: false, children: '' }, ty: ['%t', 'List', ':Ticket'], to: 'c',
    });
    rmSync(join(tickets, 'epsilon.md'));
    await until(async () => !(await unfiled('n')).re.includes('epsilon'));
  });

  it('delete removes a ticket\'s file', async () => {
    expect(await host.send(main, { id: '1', op: { 'delete!': 'delta' }, ty: 'Text', to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '1', re: 'ok', ty: 'Text', to: 'c' });
    expect(existsSync(join(tickets, 'delta.md'))).toBe(false);
  });

  it('make takes its slug from the title, its letters in ASCII: accented, of their own, or with an accent typed apart', async () => {
    expect(await host.send(main, { id: '1', op: { 'make!': ['Café menu, naïvely', '2026-12-02'] }, ty: ['Text', 'Text'], to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '1', re: 'cafe-menu-naively', ty: 'Text', to: 'c' });
    expect(readFileSync(join(tickets, 'cafe-menu-naively.md'), 'utf8')).toBe('---\ncreated: 2026-12-02\n---\n# Café menu, naïvely\n');
    expect(await host.send(main, { id: '2', op: { 'make!': ['Øresund Straße, cafe\u0301', '2026-12-02'] }, ty: ['Text', 'Text'], to: './model/tickets', fr: 'c' }))
      .toEqual({ id: '2', re: 'oresund-strasse-cafe', ty: 'Text', to: 'c' });
  });

  // `b` writes `blocked`, `a` and a move into Accepted `assigned`, a child's drop into Won't Do
  // `children`: each a line of the front matter, every other kept as written, in its place.
  it('a field written changes its line alone: one it doesn\'t know, and its place, kept', async () => {
    writeFileSync(join(tickets, 'kappa.md'), '---\nother: x\ncreated: 2026-12-01\nchildren: a, b\n---\n# Kappa\n');
    const send = (id, op, ty) => host.send(main, { id, op, ty, to: './model/tickets', fr: 'c' });
    const text = () => readFileSync(join(tickets, 'kappa.md'), 'utf8');
    await until(async () => (await send('h', { has: 'kappa' }, 'Text')).re === true);
    await send('1', { 'set_blocked!': ['kappa', 'design'] }, ['Text', 'Text']);
    await until(() => text().includes('blocked:'));
    expect(text()).toBe('---\nother: x\ncreated: 2026-12-01\nchildren: a, b\nblocked: design\n---\n# Kappa\n');
    await send('2', { 'set_assigned!': ['kappa', 'mini'] }, ['Text', 'Text']);
    await until(() => text().includes('assigned: mini'));
    await send('3', { 'set_blocked!': ['kappa', 'paused'] }, ['Text', 'Text']);
    await until(() => text().includes('paused'));
    expect(text()).toBe('---\nother: x\ncreated: 2026-12-01\nchildren: a, b\nblocked: paused\nassigned: mini\n---\n# Kappa\n');
    await send('4', { 'set_children!': ['kappa', ['b']] }, ['Text', ['%t', 'List', ['Text']]]);
    await until(() => text().includes('children: b\n'));
    await send('5', { 'set_assigned!': ['kappa', ''] }, ['Text', 'Text']);
    await until(() => !text().includes('assigned:'));
    await send('6', { 'set_blocked!': ['kappa', ''] }, ['Text', 'Text']);
    await until(() => !text().includes('blocked:'));
    expect(text()).toBe('---\nother: x\ncreated: 2026-12-01\nchildren: b\n---\n# Kappa\n');
    await send('7', { 'set_children!': ['kappa', []] }, ['Text', ['%t', 'List']]);
    await until(() => text().includes('children:\n'));
    // Emptied, it is a parent still, and stays one as another field is written.
    expect(text()).toBe('---\nother: x\ncreated: 2026-12-01\nchildren:\n---\n# Kappa\n');
    await send('8', { 'set_blocked!': ['kappa', 'design'] }, ['Text', 'Text']);
    await until(() => text().includes('blocked:'));
    expect(text()).toBe('---\nother: x\ncreated: 2026-12-01\nchildren:\nblocked: design\n---\n# Kappa\n');
  });
});
