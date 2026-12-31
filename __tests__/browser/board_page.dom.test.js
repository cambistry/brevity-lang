import fs from 'fs';
import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// The Brevity board (site/board/board.bv) keeps a copy of the `kanban` branch, each file by its
// blob sha, and reads the branch's head once a minute at most, however many pages are open. Here
// the test page serves a small branch at GitHub's paths (the API's head and tree, and raw files by
// sha) and the clock is ticked by hand, a minute a tick: a first visit reads every file; a commit,
// heard at the next tick, reads only the files whose sha changed and shows without a reload; a
// return visit in the same minute reads nothing, and the next minute the head and no file; a
// file whose read failed is read again at the next tick. (A read that fails
// ends the reader that met it, as no `catch` takes an `ex` yet: the next tick arranges the
// columns and reads what's missing.)
const board = fs.readFileSync(new URL('../../site/board/board.bv', import.meta.url), 'utf8');

const page = (fresh, failing = null, refused = false) => `
  <html>
  <head>
    <script>
      ${fresh ? 'localStorage.clear();' : ''}
      ${failing ? `const F = window.fetch; let fails = 1; window.fetch = (u, o) => String(u).endsWith('${failing}') && fails-- > 0 ? Promise.reject(new TypeError('offline')) : F(u, o);` : ''}
      ${refused ? `const G = window.fetch; let refusing = true; globalThis.__bv_answer__ = () => { refusing = false; }; window.fetch = (u, o) => refusing && String(u).includes('github') ? Promise.reject(new TypeError('refused')) : G(u, o);` : ''}
      const clock = { now: Date.UTC(2026, 11, 27, 12, 0, 0), fns: [] };
      globalThis.__bv_timers__ = {
        setInterval: (f, ms) => clock.fns.push(f),
        clearInterval: (t) => { clock.fns[t - 1] = null; },
        now: () => clock.now,
      };
      globalThis.__bv_tick__ = (ms) => { clock.now += ms; for (const f of clock.fns) if (f) f(); };
      // The board is quiet once it has drawn its columns, no read is in flight, and the document
      // hasn't changed for a while.
      let reading = 0, changed = Date.now();
      const read = window.fetch;
      window.fetch = (u, o) => { reading++; return read(u, o).finally(() => { reading--; changed = Date.now(); }); };
      new MutationObserver(() => { changed = Date.now(); }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
      globalThis.__bv_quiet__ = () => new Promise((done) => {
        const look = () => (document.getElementById('columns') && reading === 0 && Date.now() - changed > 1000 ? done() : setTimeout(look, 50));
        look();
      });
    </script>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/board.bv"></script>
  </head>
  <body></body>
  </html>
`;

const repo = '/repos/cambistry/brevity-lang';
const raw = '/cambistry/brevity-lang';
const files = {
  columns: ['c1', 'queued Queued\nactive WIP\n* Inbox\n'],
  'lists/queued': ['q1', 'b\na\n'],
  'tickets/a.md': ['a1', '# Ticket A\n'],
  'tickets/b.md': ['b1', '---\nafter: a\n---\n# Ticket B\n'],
  // A body's line `after: …` is text: only the front matter's says what a ticket comes after.
  'tickets/c.md': ['c1x', '# Ticket C\n\nafter: a, as the body says it\n'],
};
// The branch at a head: the API's head and tree, and each file raw at the head.
const branch = (head, fs) => ({
  [`${repo}/commits/kanban`]: JSON.stringify({ sha: head }),
  [`${repo}/git/trees/${head}`]: JSON.stringify({ tree: [{ type: 'tree', sha: 't', path: 'lists' }, ...Object.entries(fs).map(([path, [sha]]) => ({ type: 'blob', sha, path }))] }),
  ...Object.fromEntries(Object.entries(fs).map(([path, [, text]]) => [`${raw}/${head}/${path}`, text])),
});
// What the page read, by kind: the head, a tree, a raw file.
const served = (state) => new Proxy(state.paths, {
  get(paths, p) {
    if (p === '/board.bv') return board;
    if (typeof p === 'string' && p in paths) state.reads.push(p.endsWith('/commits/kanban') ? 'head' : p.includes('/git/trees/') ? 'tree' : Text(p));
    return paths[p];
  },
  getOwnPropertyDescriptor(paths, p) {
    return p === '/board.bv' ? { value: board, enumerable: true, configurable: true } : Object.getOwnPropertyDescriptor(paths, p);
  },
});
const Text = (p) => p.split('/').slice(4).join('/');
const settle = (p) => p.evaluate(() => globalThis.__bv_quiet__());
const shown = (p) => p.evaluate(() => [...document.querySelectorAll('section.column')].map(s =>
  `${s.id}: ${[...s.querySelectorAll('.title')].map(t => t.textContent + (t.className.trim() === 'title' ? '' : ` (${t.className.replace('title', '').trim()})`)).join(', ')}`));

describe('the Brevity board — its copy of the branch', () => {
  it('a first visit reads the head, its tree and every file, and arranges the columns', async () => {
    const state = { paths: branch('h1', files), reads: [] };
    const p = await loadPage(page(true), { sources: served(state) });
    await settle(p);
    // The head is read at once, and may be read again by a poll that finds it unmoved; each file
    // and the tree once.
    expect(state.reads).toContain('head');
    expect(state.reads.filter(r => r !== 'head').sort()).toEqual(['columns', 'lists/queued', 'tickets/a.md', 'tickets/b.md', 'tickets/c.md', 'tree']);
    expect(await shown(p)).toEqual([
      'c-queued: Ticket B (bang late), Ticket A',
      'c-active: ',
      'c-inbox: Ticket C',
    ]);
  });

  it('a commit is heard at the next tick: the new head, its tree, the two files changed, and the columns as it has them', async () => {
    const state = { paths: branch('h1', files), reads: [] };
    const p = await loadPage(page(true), { sources: served(state) });
    await settle(p);
    state.reads = [];
    Object.assign(state.paths, branch('h2', { ...files, 'lists/queued': ['q2', 'a\nb\n'], 'tickets/c.md': ['c2', '# Ticket C, renamed\n'] }));
    await p.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(p);
    expect(state.reads.sort()).toEqual(['head', 'lists/queued', 'tickets/c.md', 'tree']);
    expect(await shown(p)).toEqual([
      'c-queued: Ticket A, Ticket B (bang)',
      'c-active: ',
      'c-inbox: Ticket C, renamed',
    ]);
  });

  it('a return visit in the same minute shows the copy and reads nothing; the next minute, the head and no file', async () => {
    const state = { paths: branch('h1', files), reads: [] };
    await settle(await loadPage(page(true), { sources: served(state) }));
    state.reads = [];
    const p = await loadPage(page(false), { sources: served(state) });
    await settle(p);
    expect(state.reads).toEqual([]);
    expect(await shown(p)).toEqual([
      'c-queued: Ticket B (bang late), Ticket A',
      'c-active: ',
      'c-inbox: Ticket C',
    ]);
    await p.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(p);
    expect(state.reads).toEqual(['head']);
  });

  // Two pages open: the one that reads the head in a minute keeps it, and the other takes it from
  // Storage, reading nothing.
  it('a page beside another takes the head it read, and reads nothing', async () => {
    const state = { paths: branch('h1', files), reads: [] };
    const a = await loadPage(page(true), { sources: served(state) });
    await settle(a);
    const b = await loadPage(page(false), { sources: served(state) });
    await settle(b);
    state.reads = [];
    Object.assign(state.paths, branch('h2', { ...files, 'tickets/c.md': ['c2', '# Ticket C, renamed\n'] }));
    await a.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(a);
    expect(state.reads.sort()).toEqual(['head', 'tickets/c.md', 'tree']);
    state.reads = [];
    await b.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(b);
    expect(state.reads).toEqual([]);
    expect(await shown(b)).toEqual([
      'c-queued: Ticket B (bang late), Ticket A',
      'c-active: ',
      'c-inbox: Ticket C, renamed',
    ]);
  });
});

describe('the Brevity board — a read that failed', () => {
  it('is read again at the next tick, the head unchanged, and the columns arranged', async () => {
    const state = { paths: branch('h1', files), reads: [] };
    const p = await loadPage(page(true, '/tickets/c.md'), { sources: served(state) });
    await settle(p);
    state.reads = [];
    await p.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(p);
    expect(state.reads.sort()).toEqual(['head', 'tickets/c.md']);
    expect(await shown(p)).toEqual([
      'c-queued: Ticket B (bang late), Ticket A',
      'c-active: ',
      'c-inbox: Ticket C',
    ]);
  });
});

// What the copy keeps (the store's quota is about 5 MB): a ticket in Done above its newest 30 (the
// bottom of `lists/done`), or in Nope, by its front matter and title alone, its card greyed; and a
// new head's shas only, the old head's it no longer names dropped.
const done = Array.from({ length: 31 }, (_, i) => `d${i + 1}`);
const ticket = (n) => `---\ncreated: 2026-12-28\n---\n# Ticket ${n}\n\nIts text.\n`;
const kept = {
  columns: ['c1', 'queued Queued\ndone Done\nnope Nope\n* Inbox\n'],
  'lists/queued': ['q1', 'a\n'],
  'lists/done': ['l1', done.join('\n') + '\n'],
  'lists/nope': ['n1', 'x\n'],
  'tickets/a.md': ['a1', ticket('A')],
  'tickets/x.md': ['x1', ticket('X')],
  ...Object.fromEntries(done.map(d => [`tickets/${d}.md`, [`${d}s`, ticket(d.toUpperCase())]])),
};
const store = (p, keys) => p.evaluate((keys) => keys.map(k => localStorage.getItem(k)), keys);
const shade = (p, slugs) => p.evaluate((slugs) => slugs.map(s => [...document.querySelectorAll('a.card')].find(a => a.getAttribute('href').endsWith(`/${s}`))?.className), slugs);

describe('the Brevity board — what its copy keeps', () => {
  it('keeps Done above its newest 30, and Nope, by front matter and title, greyed; the rest whole', async () => {
    const state = { paths: branch('h1', kept), reads: [] };
    const p = await loadPage(page(true), { sources: served(state) });
    await settle(p);
    expect(await store(p, ['d1s', 'd2s', 'd31s', 'x1', 'a1'])).toEqual([
      '---\ncreated: 2026-12-28\n---\n# Ticket D1',
      ticket('D2'),
      ticket('D31'),
      '---\ncreated: 2026-12-28\n---\n# Ticket X',
      ticket('A'),
    ]);
    expect(await shade(p, ['d1', 'd2', 'x', 'a'])).toEqual(['card short', 'card ', 'card short', 'card ']);
  });

  it('a commit: the ticket it pushes past the newest 30 kept short, the shas it no longer names dropped', async () => {
    const state = { paths: branch('h1', kept), reads: [] };
    const p = await loadPage(page(true), { sources: served(state) });
    await settle(p);
    Object.assign(state.paths, branch('h2', {
      ...kept,
      'lists/done': ['l2', [...done, 'a'].join('\n') + '\n'],
      'lists/queued': ['q2', ''],
      'tickets/x.md': ['x2', ticket('X, renamed')],
    }));
    await p.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(p);
    expect(await store(p, ['d2s', 'x1', 'x2', 'l1', 'q1', 'a1'])).toEqual([
      '---\ncreated: 2026-12-28\n---\n# Ticket D2',
      null,
      '---\ncreated: 2026-12-28\n---\n# Ticket X, renamed',
      null,
      null,
      ticket('A'),
    ]);
    expect(await shade(p, ['d2', 'd3', 'a'])).toEqual(['card short', 'card ', 'card ']);
  });
});

// What a visitor sees as the copy comes in: the tickets being worked first, a title's `code` as
// code, and a column whose cards a commit leaves alone the same element, where it was scrolled to.
const visited = {
  columns: ['c1', '* Inbox\nqueued Queued\nactive WIP\n'],
  'lists/queued': ['q1', 'z\n'],
  'lists/active': ['w1', 'y\n'],
  ...Object.fromEntries(['a', 'b', 'c'].map(n => [`tickets/${n}.md`, [`t${n}`, `# Ticket ${n}\n`]])),
  'tickets/y.md': ['y1', '# Fix: `over` takes a `Text`\n'],
  'tickets/z.md': ['z1', '# Ticket z\n'],
};

describe('the Brevity board — as it comes in', () => {
  it('reads the tickets being worked, then those next in line, before the rest', async () => {
    const state = { paths: branch('h1', visited), reads: [] };
    await settle(await loadPage(page(true), { sources: served(state) }));
    const tickets = state.reads.filter(r => r.startsWith('tickets/'));
    expect(tickets.slice(0, 2).sort()).toEqual(['tickets/y.md', 'tickets/z.md']);
    expect(tickets.length).toBe(5);
  });

  it('shows a title\'s `code` as code', async () => {
    const p = await loadPage(page(true), { sources: served({ paths: branch('h1', visited), reads: [] }) });
    await settle(p);
    expect(await p.evaluate(() => [...document.querySelectorAll('#c-active .title code')].map(c => c.textContent))).toEqual(['over', 'Text']);
    expect(await shown(p)).toEqual(['c-inbox: Ticket a, Ticket b, Ticket c', 'c-queued: Ticket z', 'c-active: Fix: over takes a Text']);
  });

  it('a commit leaves a column whose cards it doesn\'t change as it is, and changes the others in place', async () => {
    const state = { paths: branch('h1', visited), reads: [] };
    const p = await loadPage(page(true), { sources: served(state) });
    await settle(p);
    await p.evaluate(() => { globalThis.held = [document.querySelector('#c-inbox a.card'), document.getElementById('c-queued')]; });
    Object.assign(state.paths, branch('h2', { ...visited, 'tickets/z.md': ['z2', '# Ticket z, renamed\n'] }));
    await p.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(p);
    expect(await p.evaluate(() => [document.querySelector('#c-inbox a.card') === globalThis.held[0], document.getElementById('c-queued') === globalThis.held[1]])).toEqual([true, true]);
    expect(await shown(p)).toEqual(['c-inbox: Ticket a, Ticket b, Ticket c', 'c-queued: Ticket z, renamed', 'c-active: Fix: over takes a Text']);
  });

  it('a list whose read failed is read again at the next tick, and then the tickets', async () => {
    const state = { paths: branch('h1', visited), reads: [] };
    const p = await loadPage(page(true, '/lists/active'), { sources: served(state) });
    await settle(p);
    await p.evaluate(() => globalThis.__bv_tick__(60000));
    await settle(p);
    expect(await shown(p)).toEqual(['c-inbox: Ticket a, Ticket b, Ticket c', 'c-queued: Ticket z', 'c-active: Fix: over takes a Text']);
  });
});

// GitHub limits what one network reads in an hour, and a read it refuses says nothing: the page
// says so after two ticks with no answer, and the board shows once there's one.
describe('the Brevity board — when GitHub doesn\'t answer', () => {
  const late = (p) => p.evaluate(() => document.getElementById('late').textContent);

  it('says so on a first visit, and shows the board once the head is read', async () => {
    const p = await loadPage(page(true, null, true), { sources: served({ paths: branch('h1', files), reads: [] }) });
    await settle(p);
    expect(await late(p)).toBe('');
    for (let i = 0; i < 2; i++) { await p.evaluate(() => globalThis.__bv_tick__(60000)); await settle(p); }
    expect(await late(p)).toMatch(/^GitHub hasn't answered yet/);
    await p.evaluate(() => { globalThis.__bv_answer__(); globalThis.__bv_tick__(60000); });
    await settle(p);
    expect(await late(p)).toBe('');
    expect(await shown(p)).toEqual(['c-queued: Ticket B (bang late), Ticket A', 'c-active: ', 'c-inbox: Ticket C']);
  });

  it('on a return visit, shows the copy it kept and says it may be out of date', async () => {
    const sources = served({ paths: branch('h1', files), reads: [] });
    await settle(await loadPage(page(true), { sources }));
    const p = await loadPage(page(false, null, true), { sources });
    await settle(p);
    // Its own minute it reads nothing; the next it asks, and the ticks after with no answer count.
    for (let i = 0; i < 3; i++) { await p.evaluate(() => globalThis.__bv_tick__(60000)); await settle(p); }
    expect(await late(p)).toMatch(/may be out of date/);
    expect(await shown(p)).toEqual(['c-queued: Ticket B (bang late), Ticket A', 'c-active: ', 'c-inbox: Ticket C']);
  });
});

// A card is a ticket's title and its badges, as the console board marks them: the workstation
// working on it (its claim's station) or else the one it's assigned to, why it's blocked, a
// rejection not answered, work on its branch, a parent's children done, a child's mark, the day it
// was filed. A parent's title is marked for italics. Inbox and Done are newest first, and each
// column says what it holds. Each ticket's place is kept for the ticket page.
const marked = {
  columns: ['c1', 'active WIP\nqueued Queued\ndone Done\n* Inbox\n'],
  'lists/active': ['w1', 'p\n'],
  'lists/queued': ['q1', 'k1\n'],
  'lists/done': ['d1', 'k2\nd3\n'],
  'claims/p': ['cp', 'station: mini\nsince: 2026-12-31T10:00:00.000Z\n'],
  'tickets/p.md': ['p1', '---\ncreated: 2026-12-30\nbranch: t/p\nchildren: k1, k2\n---\n# The parent\n'],
  'tickets/k1.md': ['k11', '---\ncreated: 2026-12-29\nblocked: design\nassigned: studio\n---\n# Kid one\n\n## Rejected\n\nNot yet.\n'],
  'tickets/k2.md': ['k21', '---\ncreated: 2026-12-28\n---\n# Kid two\n\n## Rejected\n\nNot yet.\n\nAnswered by abc.\n'],
  'tickets/d3.md': ['d31', '---\ncreated: 2026-12-02\n---\n# Landed last\n'],
  'tickets/n1.md': ['n11', '---\ncreated: 2026-12-01\n---\n# Older\n'],
  'tickets/n2.md': ['n21', '---\ncreated: 2026-12-20\n---\n# Newer\n'],
};
const badges = (p) => p.evaluate(() => [...document.querySelectorAll('a.card')].map(a =>
  `${a.getAttribute('href').split('/').pop()}: ${[...a.querySelectorAll('.badge')].map(b => `${b.className.replace('badge ', '')} ${b.textContent}`).join(', ')}`));

describe('the Brevity board — its cards', () => {
  it('a title and its badges; a parent marked; Inbox and Done newest first; each ticket\'s place kept', async () => {
    const p = await loadPage(page(true), { sources: served({ paths: branch('h1', marked), reads: [] }) });
    await settle(p);
    expect(await shown(p)).toEqual(['c-active: The parent (parent)', 'c-queued: Kid one', 'c-done: Landed last, Kid two', 'c-inbox: Newer, Older']);
    expect(await p.evaluate(() => [...document.querySelectorAll('.column .about')].map(a => a.textContent))).toEqual([
      'Being worked on now.', 'Next in line, in the order they\'ll be taken.', 'Landed, newest first.', 'Filed and not yet sorted, newest first.',
    ]);
    expect(await badges(p)).toEqual([
      'p: claim mini, branch ⎇, count 1/2, date 2026-12-30',
      'k1: assigned studio, blocked design, rejected rejected, child ⤴, date 2026-12-29',
      'd3: date 2026-12-02',
      'k2: child ⤴, date 2026-12-28',
      'n2: date 2026-12-20',
      'n1: date 2026-12-01',
    ]);
    expect(await store(p, ['places'])).toEqual([[
      'p\tactive\tWIP\tThe parent\tmini\t',
      'k1\tqueued\tQueued\tKid one\t\tp',
      'd3\tdone\tDone\tLanded last\t\t',
      'k2\tdone\tDone\tKid two\t\tp',
      'n2\tinbox\tInbox\tNewer\t\t',
      'n1\tinbox\tInbox\tOlder\t\t',
    ].join('\n')]);
  });

  // Each word typed is in a card's title or slug, any case; the tabs of the columns on screen are
  // marked.
  it('the filter keeps the cards that hold each word; the tabs on screen are marked', async () => {
    const p = await loadPage(page(true), { sources: served({ paths: branch('h1', marked), reads: [] }) });
    await settle(p);
    const type = (text) => p.evaluate((t) => {
      const box = document.getElementById('filter');
      box.value = t;
      box.dispatchEvent(new Event('input'));
    }, text);
    await type('KID');
    await settle(p);
    expect(await shown(p)).toEqual(['c-active: ', 'c-queued: Kid one', 'c-done: Kid two', 'c-inbox: ']);
    await type('kid  k2');
    await settle(p);
    expect(await shown(p)).toEqual(['c-active: ', 'c-queued: ', 'c-done: Kid two', 'c-inbox: ']);
    await type('');
    await settle(p);
    expect(await shown(p)).toEqual(['c-active: The parent (parent)', 'c-queued: Kid one', 'c-done: Landed last, Kid two', 'c-inbox: Newer, Older']);
    expect(await p.evaluate(() => document.querySelector('#tabs a[href="#c-active"]').classList.contains('on'))).toBe(true);
  });
});
