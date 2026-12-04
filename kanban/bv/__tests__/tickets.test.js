import { EventEmitter } from 'events';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// The board's tickets actor (kanban/bv/model/tickets.bv), run by opre beside the board's root, over a
// .kanban of its own: each message to it whole, and its reply whole.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-tickets-'));
const app = join(root, 'kanban', 'bv');
const tickets = join(root, '.kanban', 'tickets');
mkdirSync(app, { recursive: true });
mkdirSync(tickets, { recursive: true });
mkdirSync(join(root, '.kanban', 'lists'), { recursive: true });
writeFileSync(join(root, 'kanban', 'columns'), '');
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.opre-build|\.scratch/.test(src) });
writeFileSync(join(tickets, 'alpha.md'), '---\ncreated: 2026-11-30\nstatus: review\ncommit: https://github.com/o/r/commit/a1\n---\n# Alpha\n\nThe first.\n');
writeFileSync(join(tickets, 'beta.md'), 'C# notes come first\n\n# Beta\n');

const pushed = [];
// The board's view takes a terminal when it starts: a stand-in here, never the test's own.
const stdin = Object.assign(new EventEmitter(), { setRawMode() {}, resume() {}, pause() {}, setEncoding() {} });
const stdout = Object.assign(new EventEmitter(), { columns: 80, rows: 24, write: () => true });
const proc = { env: {}, stdin, stdout, on() {}, exit() {} };
const host = await start([appOf('kanban/bv', { root })], { external: (m) => pushed.push(m), process: proc });
const [main] = host.roots;
const until = async (check) => {
  for (let i = 0; i < 100; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 20)); }
};

afterAll(() => {
  host.close();
  rmSync(root, { recursive: true, force: true });
});

describe('the board\'s tickets', () => {
  it('reads every ticket from its file as it comes up: its title is its heading, the first line `# …`', async () => {
    await until(async () => (await host.send(main, { id: 'n', op: 'all', to: './model/tickets', from: 'c' })).re[0].length === 2);
    expect(await host.send(main, { id: '2', op: 'all', to: './model/tickets', from: 'c' })).toEqual({
      id: '2',
      re: [[
        [{ slug: 'alpha', title: 'Alpha', created: '2026-11-30', rejected: false, commit: 'https://github.com/o/r/commit/a1' }],
        [{ slug: 'beta', title: 'Beta', created: '', rejected: false, commit: '' }],
      ]],
      ty: [['%t', 'List', [':Ticket']]],
      to: 'c',
    });
  });

  it('says when it has read every ticket once', async () => {
    expect(await host.send(main, { id: '1', op: 'loaded', to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: [true], ty: ['Boolean'], to: 'c' });
  });

  it('lists every slug newest first, those of one day by slug', async () => {
    expect(await host.send(main, { id: '1', op: 'newest', to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: [['alpha', 'beta']], ty: [['%t', 'List', ['Text']]], to: 'c' });
  });

  it('reads a ticket\'s body, without its front matter', async () => {
    expect(await host.send(main, { id: '1', op: [['alpha'], 'body'], ty: [['Text']], to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: ['# Alpha\n\nThe first.\n'], ty: ['Text'], to: 'c' });
  });

  it('set_body writes the body and keeps the front matter as it is written', async () => {
    expect(await host.send(main, { id: '1', op: [['alpha', '# Alpha\n\nEdited.\n'], 'set_body!'], ty: [['Text', 'Text']], to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: ['#<:>'], ty: ['*'], to: 'c' });
    expect(readFileSync(join(tickets, 'alpha.md'), 'utf8')).toBe('---\ncreated: 2026-11-30\nstatus: review\ncommit: https://github.com/o/r/commit/a1\n---\n# Alpha\n\nEdited.\n');
  });

  it('create writes a new ticket\'s file, and refuses a slug that has one', async () => {
    expect(await host.send(main, { id: '1', op: [['gamma', 'Gamma', '2026-12-01'], 'create!'], ty: [['Text', 'Text', 'Text']], to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: ['ok'], ty: ['Text'], to: 'c' });
    // Its date alone: its column is its list's.
    expect(readFileSync(join(tickets, 'gamma.md'), 'utf8')).toBe('---\ncreated: 2026-12-01\n---\n# Gamma\n');
    expect(await host.send(main, { id: '2', op: [['gamma', 'Other', '2026-12-02'], 'create!'], ty: [['Text', 'Text', 'Text']], to: './model/tickets', from: 'c' }))
      .toEqual({ id: '2', re: ['conflict'], ty: ['Text'], to: 'c' });
    expect(readFileSync(join(tickets, 'gamma.md'), 'utf8')).toBe('---\ncreated: 2026-12-01\n---\n# Gamma\n');
  });

  it('it is current with the files: one added on disk, one retitled', async () => {
    const titles = async () => (await host.send(main, { id: 't', op: 'all', to: './model/tickets', from: 'c' })).re[0].map(([t]) => t.title);
    await until(async () => (await titles()).length === 3);
    writeFileSync(join(tickets, 'delta.md'), '# Delta\n');
    await until(async () => (await titles()).includes('Delta'));
    expect(await titles()).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma']);
    writeFileSync(join(tickets, 'beta.md'), '# Beta, renamed\n');
    await until(async () => (await titles()).includes('Beta, renamed'));
    expect(await titles()).toEqual(['Alpha', 'Beta, renamed', 'Delta', 'Gamma']);
  });

  it('stays current through files added and deleted while it reads: every ticket held, none twice, none missing', async () => {
    const slugs = async () => (await host.send(main, { id: 's', op: 'all', to: './model/tickets', from: 'c' })).re[0].map(([t]) => t.slug);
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
    expect((await slugs()).filter((s) => s.startsWith('churn-'))).toEqual(kept);
    expect(await host.send(main, { id: '1', op: 'newest', to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: [['gamma', 'alpha', 'beta', ...kept, 'delta']], ty: [['%t', 'List', ['Text']]], to: 'c' });
    for (const n of kept) rmSync(join(tickets, `${n}.md`));
    await until(async () => !(await slugs()).some((s) => s.startsWith('churn-')));
    expect(await slugs()).toEqual(['alpha', 'beta', 'delta', 'gamma']);
  });

  it('a ticket made here is held as a ticket from the moment its file changes, before the listing is read again', async () => {
    const held = async () => (await host.send(main, { id: 'a', op: 'all', to: './model/tickets', from: 'c' })).re[0].map(([t]) => t?.slug ?? null);
    expect(await host.send(main, { id: '1', op: [['Epsilon', '2026-12-04'], 'make!'], ty: [['Text', 'Text']], to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: ['epsilon'], ty: ['Text'], to: 'c' });
    // Read as each change comes: every one a ticket, none a hole.
    const seen = [];
    for (let i = 0; i < 100 && !seen.at(-1)?.includes('epsilon'); i++) {
      seen.push(await held());
      await new Promise((ok) => setTimeout(ok, 2));
    }
    expect(seen.flat().filter((s) => s === null)).toEqual([]);
    expect(await host.send(main, { id: '2', op: 'newest', to: './model/tickets', from: 'c' }))
      .toEqual({ id: '2', re: [['epsilon', 'gamma', 'alpha', 'beta', 'delta']], ty: [['%t', 'List', ['Text']]], to: 'c' });
    rmSync(join(tickets, 'epsilon.md'));
    await until(async () => !(await held()).includes('epsilon'));
  });

  it('finds a ticket by its slug', async () => {
    expect(await host.send(main, { id: '1', op: [['delta'], 'find'], ty: [['Text']], to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: [[{ slug: 'delta', title: 'Delta', created: '', rejected: false, commit: '' }]], ty: [':Ticket'], to: 'c' });
  });

  it('delete removes a ticket\'s file', async () => {
    expect(await host.send(main, { id: '1', op: [['delta'], 'delete!'], ty: [['Text']], to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: ['ok'], ty: ['Text'], to: 'c' });
    expect(existsSync(join(tickets, 'delta.md'))).toBe(false);
  });

  it('make takes its slug from the title, its letters in ASCII: accented, of their own, or with an accent typed apart', async () => {
    expect(await host.send(main, { id: '1', op: [['Café menu, naïvely', '2026-12-02'], 'make!'], ty: [['Text', 'Text']], to: './model/tickets', from: 'c' }))
      .toEqual({ id: '1', re: ['cafe-menu-naively'], ty: ['Text'], to: 'c' });
    expect(readFileSync(join(tickets, 'cafe-menu-naively.md'), 'utf8')).toBe('---\ncreated: 2026-12-02\n---\n# Café menu, naïvely\n');
    expect(await host.send(main, { id: '2', op: [['Øresund Straße, cafe\u0301', '2026-12-02'], 'make!'], ty: [['Text', 'Text']], to: './model/tickets', from: 'c' }))
      .toEqual({ id: '2', re: ['oresund-strasse-cafe'], ty: ['Text'], to: 'c' });
  });
});
