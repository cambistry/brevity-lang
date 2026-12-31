import fs from 'fs';
import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// A ticket's page (site/board/t.bv, `t.html#status/slug`): its title, where it is, its front matter,
// the tickets it comes after and its children by the board's places (kept in Storage by the board,
// seeded here as a visit to it leaves them), then its text, rendered by the page's Markdown. The
// test page serves the ticket at GitHub's path, and its clock is ticked by hand.
const ticketPage = fs.readFileSync(new URL('../../site/board/t.bv', import.meta.url), 'utf8');

const places = [
  'x\tactive\tWIP\tFix: `over` stops\tmini\tp',
  'a\tqueued\tQueued\tThe first\t\t',
  'b\tdone\tDone\tThe second\t\t',
  'p\tqueued\tQueued\tThe parent\t\t',
].join('\n');

const html = ({ refused = false, seeded = true } = {}) => `
  <html>
  <head>
    <script>
      location.hash = '#active/x';
      localStorage.clear();
      ${seeded ? `localStorage.setItem('places', ${JSON.stringify(places)});` : ''}
      ${refused ? `const F = window.fetch; let refusing = true; globalThis.__bv_answer__ = () => { refusing = false; }; window.fetch = (u, o) => refusing && String(u).includes('github') ? Promise.reject(new TypeError('refused')) : F(u, o);` : ''}
      const fns = [];
      globalThis.__bv_timers__ = { setInterval: (f) => fns.push(f), clearInterval: (t) => { fns[t - 1] = null; }, now: () => Date.UTC(2026, 11, 31) };
      globalThis.__bv_tick__ = () => { for (const f of fns) if (f) f(); };
    </script>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/t.bv"></script>
  </head>
  <body></body>
  </html>
`;
const path = '/cambistry/brevity-lang/kanban/tickets/x.md';
const until = (p, selector) => p.evaluate(async (s) => {
  for (let i = 0; i < 200 && !document.querySelector(s); i++) await new Promise(r => setTimeout(r, 25));
}, selector);
const ticket = [
  '---',
  'created: 2026-12-30',
  'after: b, gone, a',
  'children: a, b',
  'blocked: design',
  'commit: https://github.com/cambistry/brevity-lang/commit/abc',
  'see: https://example.com/x',
  '---',
  '# Fix: `over` stops',
  '',
  '## Decision',
  '',
  '- one `x`, after `a`',
  '- **two**',
  '',
  '<script>window.ran = 1</script>',
  '',
].join('\n');

describe('a ticket\'s page', () => {
  it("its title (the tab's too), where it is, its parent, its front matter, and what it comes after and its children by their columns", async () => {
    const p = await loadPage(html(), { sources: { '/t.bv': ticketPage, [path]: ticket } });
    await until(p, '#ticket-body h1');
    expect(await p.evaluate(() => {
      const head = document.querySelector('#ticket-body .head');
      const items = (h) => [...[...head.querySelectorAll('.links')].find(l => l.querySelector('h2').textContent.startsWith(h)).querySelectorAll('li')]
        .map(li => `${li.querySelector('a').getAttribute('href')} ${li.querySelector('a').textContent} · ${li.querySelector('.column').textContent}`);
      return {
        tab: document.title,
        back: document.getElementById('back').textContent,
        title: [head.querySelector('h1').innerHTML, head.querySelector('h1').className],
        where: head.querySelector('.where').textContent,
        child: head.querySelector('.child').innerHTML,
        front: [...head.querySelectorAll('.front .f')].map(f => f.innerHTML),
        headings: [...head.querySelectorAll('.links h2')].map(h => h.textContent),
        after: items('After'),
        children: items('Children'),
      };
    })).toEqual({
      tab: 'Fix: over stops · Brevity task board',
      back: '‹WIP',
      title: ['<span>Fix: </span><code>over</code><span> stops</span>', 'parent'],
      where: 'WIP · 2026-12-30 · x.md · worked by mini',
      child: 'A child of <a href="t.html#queued/p"><span>The parent</span></a>',
      front: [
        '<strong>blocked</strong><span>design</span>',
        '<strong>commit</strong><span><a href="https://github.com/cambistry/brevity-lang/commit/abc">commit/abc</a></span>',
        '<strong>see</strong><span>https://example.com/x</span>',
      ],
      headings: ['After', 'Children, 1 of 2 done'],
      after: ['t.html#queued/a The first · Queued', 't.html#done/b The second · Done', 't.html#/gone gone · not on the board'],
      children: ['t.html#queued/a The first · Queued', 't.html#done/b The second · Done'],
    });
  });

  it('its text as GitHub renders Markdown, a script in it taken out, a slug in it as code a link to its ticket', async () => {
    const p = await loadPage(html(), { sources: { '/t.bv': ticketPage, [path]: ticket } });
    await until(p, '#ticket-body .md a');
    expect(await p.evaluate(() => [document.querySelector('#ticket-body .md').innerHTML, window.ran ?? null]))
      .toEqual(['<h2>Decision</h2>\n<ul>\n<li>one <code>x</code>, after <a href="t.html#queued/a"><code>a</code></a></li>\n<li><strong>two</strong></li>\n</ul>\n', null]);
  });

  it('a ticket the board hasn\'t seen: its slug where its column would be, back to the column it came from', async () => {
    const p = await loadPage(html({ seeded: false }), { sources: { '/t.bv': ticketPage, [path]: '# Here\n\nNow.\n' } });
    await until(p, '#ticket-body h1');
    expect(await p.evaluate(() => [document.getElementById('back').textContent, document.querySelector('#ticket-body .where').textContent, document.querySelector('#ticket-body .child')]))
      .toEqual(['‹active', 'x.md', null]);
  });

  it('a ticket GitHub doesn\'t send: the page says so after two ticks, and shows it once it\'s sent', async () => {
    const p = await loadPage(html({ refused: true }), { sources: { '/t.bv': ticketPage, [path]: '# Here\n\nNow.\n' } });
    await until(p, '#ticket-body .status');
    const status = () => p.evaluate(async () => { await new Promise(r => setTimeout(r, 100)); return document.querySelector('#ticket-body .status')?.textContent; });
    expect(await status()).toBe('Loading the ticket…');
    for (let i = 0; i < 2; i++) { await p.evaluate(() => globalThis.__bv_tick__()); await status(); }
    expect(await status()).toMatch(/^GitHub hasn't sent this ticket/);
    await p.evaluate(() => { globalThis.__bv_answer__(); globalThis.__bv_tick__(); });
    await until(p, '#ticket-body h1');
    expect(await p.evaluate(() => [document.querySelector('#ticket-body h1').textContent, document.querySelector('#ticket-body .md').innerHTML])).toEqual(['Here', '<p>Now.</p>\n']);
  });
});
