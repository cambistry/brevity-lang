import { cpSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// The board's print (kanban/bv/view/print.bv), `opre run kanban/bv --print [status…]`: the board as
// text on stdout, then the end. Over a .kanban of its own, this station named by BREVITY_STATION.
const bv = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'board-print-'));
const app = join(root, 'kanban', 'bv');
const lists = join(root, '.kanban', 'lists');
const tickets = join(root, '.kanban', 'tickets');
const claims = join(root, '.kanban', 'claims');
for (const d of [app, lists, tickets, claims]) mkdirSync(d, { recursive: true });
cpSync(join(bv, '..', 'station.mjs'), join(root, 'kanban', 'station.mjs'));
cpSync(bv, app, { recursive: true, filter: (src) => !/__tests__|\.opre-build|\.scratch/.test(src) });
writeFileSync(join(root, '.kanban', 'columns'), 'inbox   Inbox\nactive  Active\nreview  Review\n');
writeFileSync(join(lists, 'inbox'), 'alpha\ngone\n');
writeFileSync(join(lists, 'active'), 'beta\n');
writeFileSync(join(lists, 'review'), 'gamma\nepsilon\n');
writeFileSync(join(tickets, 'alpha.md'), '# Alpha\n');
writeFileSync(join(tickets, 'beta.md'), '# Beta\n');
writeFileSync(join(tickets, 'gamma.md'), '# Gamma\n\n## Rejected 2026-12-02\n\nwhy\n');
writeFileSync(join(tickets, 'delta.md'), '---\ncreated: 2026-12-01\n---\n# Delta\n');
// A title as written: a lone `\\`, a pair, and `#<`.
writeFileSync(join(tickets, 'epsilon.md'), '# Epsilon `\\`, `\\\\` and #< as written\n');
writeFileSync(join(claims, 'beta'), 'station: Christophers-MacBook-Pro-3\nsince: 2026-12-02T10:00:00.000Z\nlast: 2026-12-02T10:00:00.000Z\n');
writeFileSync(join(claims, 'gamma'), 'station: Chriss-Mac-mini\nsince: 2026-12-02T10:00:00.000Z\nlast: 2026-12-02T10:00:00.000Z\n');

// The app run with these args: what it writes, and how it ends.
const run = (args) => new Promise((resolve) => {
  let out = '';
  const proc = {
    env: { BREVITY_STATION: 'Christophers-MacBook-Pro-3' },
    stdout: { write: (s) => { out += s; return true; } },
    on() {},
    exit: (code) => resolve({ out, code }),
  };
  start([appOf('kanban/bv', { root })], { process: proc, args });
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('the board\'s print', () => {
  it('writes every column, its name, its status and its count, then a line per card, and ends', async () => {
    expect(await run(['--print'])).toEqual({
      code: 0,
      out: [
        // Inbox: the tickets no other list holds, newest first, then any its list names
        // with no ticket file.
        '## Inbox (inbox, 3)',
        '- Delta  [delta]',
        '- Alpha  [alpha]',
        '- gone  (not found here: no ticket file in this checkout)  [gone]',
        '',
        '## Active (active, 1)',
        '* Beta  [beta] [pro3]',
        '',
        '## Review (review, 2)',
        '- Gamma  [gamma] [mini] !rejected',
        '- Epsilon `\\`, `\\\\` and #< as written  [epsilon]',
        '',
        '',
      ].join('\n'),
    });
  });

  it('writes only the statuses named', async () => {
    expect(await run(['--print', 'active', 'review'])).toEqual({
      code: 0,
      out: '## Active (active, 1)\n* Beta  [beta] [pro3]\n\n## Review (review, 2)\n- Gamma  [gamma] [mini] !rejected\n- Epsilon `\\`, `\\\\` and #< as written  [epsilon]\n\n',
    });
  });
});
