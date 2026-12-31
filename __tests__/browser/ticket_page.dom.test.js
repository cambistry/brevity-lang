import fs from 'fs';
import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// A ticket's page (site/board/t.bv, `t.html#status/slug`): its front matter, then its Markdown as
// elements. Each is made as an element with text in it, so markup in a ticket shows as its
// characters. The test page serves the ticket at GitHub's path, and its clock is ticked by hand.
const ticketPage = fs.readFileSync(new URL('../../site/board/t.bv', import.meta.url), 'utf8');

const html = (refused = false) => `
  <html>
  <head>
    <script>
      location.hash = '#active/x';
      ${refused ? `const F = window.fetch; let refusing = true; globalThis.__bv_answer__ = () => { refusing = false; }; window.fetch = (u, o) => refusing && String(u).includes('github') ? Promise.reject(new TypeError('refused')) : F(u, o);` : ''}
      const fns = [];
      globalThis.__bv_timers__ = { setInterval: (f) => fns.push(f), clearInterval: (t) => { fns[t - 1] = null; }, now: () => Date.UTC(2026, 11, 30) };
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
// A ticket's body, as the page draws it.
const drawn = async (text) => {
  const p = await loadPage(html(), { sources: { '/t.bv': ticketPage, [path]: `---\ncreated: 2026-12-30\n---\n# T\n\n${text}` } });
  await until(p, '#ticket-body .md');
  return p.evaluate(() => document.querySelector('#ticket-body .md').innerHTML);
};

describe('a ticket\'s page — its Markdown', () => {
  it('paragraphs, their lines joined, and headings', async () => {
    expect(await drawn('one\ntwo\n\n## Decision\n### Then\nthree')).toBe('<p>one two</p><h2>Decision</h2><h3>Then</h3><p>three</p>');
  });

  it('code, strong and em in a line; strong around code; a mark that pairs with none, and `*Integer`, as text', async () => {
    expect(await drawn('`a ** b` **c `d` e** *f* a_b_c 2 * 3')).toBe('<p><code>a ** b</code> <strong>c </strong><strong><code>d</code></strong><strong> e</strong> <em>f</em> a_b_c 2 * 3</p>');
    expect(await drawn('n *Integer = 0, then `x and **y')).toBe('<p>n *Integer = 0, then `x and **y</p>');
    expect(await drawn('`` a `b` ``')).toBe('<p><code>a `b`</code></p>');
  });

  it('lists: nested, a wrapped line, a fence in an item, and an ordered one from its first number', async () => {
    expect(await drawn('- one\n  more\n  - inner\n- two\n\n  ```\n  code\n    in\n  ```\n\n3. three\n4. four'))
      .toBe('<ul><li><p>one more</p><ul><li><p>inner</p></li></ul></li><li><p>two</p><pre><code>code\n  in</code></pre></li></ul><ol start="3"><li><p>three</p></li><li><p>four</p></li></ol>');
  });

  it('fenced and indented code, its marks and blank lines kept', async () => {
    expect(await drawn('```brevity\na = `b`\n\n- c\n```\n\n    four\n      six\n\nend')).toBe('<pre><code>a = `b`\n\n- c</code></pre><pre><code>four\n  six\n</code></pre><p>end</p>');
  });

  it('a table, a `|` in a cell escaped, and a table with no heading', async () => {
    expect(await drawn('| a | `b` |\n|---|:-:|\n| 1 \\| 2 | |')).toBe('<table><thead><tr><th>a</th><th><code>b</code></th></tr></thead><tbody><tr><td>1 | 2</td><td></td></tr></tbody></table>');
    expect(await drawn('| a | b |')).toBe('<table><thead></thead><tbody><tr><td>a</td><td>b</td></tr></tbody></table>');
  });

  it('a quote and a rule', async () => {
    expect(await drawn('> said\n> so\n\n---\n\nend')).toBe('<blockquote><p>said so</p></blockquote><hr><p>end</p>');
  });

  it('HTML, a script and a link in a ticket are its characters', async () => {
    const out = await drawn('<img src=x onerror="alert(1)"> <b>hi</b>\n\n<script>alert(1)</script>\n\n[a](javascript:alert(1))');
    expect(out).toBe('<p>&lt;img src=x onerror="alert(1)"&gt; &lt;b&gt;hi&lt;/b&gt;</p><p>&lt;script&gt;alert(1)&lt;/script&gt;</p><p>[a](javascript:alert(1))</p>');
  });
});

describe('a ticket\'s page — around its text', () => {
  it('its title\'s code as code, and a front matter address on this repo, that alone, a link', async () => {
    const text = '---\ncommit: https://github.com/cambistry/brevity-lang/commit/abc\nsee: https://example.com/x\n---\n# Fix: `over` stops\n\nBody.\n';
    const p = await loadPage(html(), { sources: { '/t.bv': ticketPage, [path]: text } });
    await until(p, '#ticket-body .md');
    expect(await p.evaluate(() => document.querySelector('#ticket-body h1').innerHTML)).toBe('Fix: <code>over</code> stops');
    expect(await p.evaluate(() => [...document.querySelectorAll('.front a')].map(a => [a.textContent, a.getAttribute('href')]))).toEqual([['commit/abc', 'https://github.com/cambistry/brevity-lang/commit/abc']]);
    expect(await p.evaluate(() => document.querySelector('.front').textContent)).toContain('https://example.com/x');
  });

  it('a ticket GitHub doesn\'t send: the page says so after two ticks, and shows it once it\'s sent', async () => {
    const p = await loadPage(html(true), { sources: { '/t.bv': ticketPage, [path]: '# Here\n\nNow.\n' } });
    await until(p, '#ticket-body .status');
    const status = () => p.evaluate(async () => { await new Promise(r => setTimeout(r, 100)); return document.querySelector('#ticket-body .status')?.textContent; });
    expect(await status()).toBe('Loading the ticket…');
    for (let i = 0; i < 2; i++) { await p.evaluate(() => globalThis.__bv_tick__()); await status(); }
    expect(await status()).toMatch(/^GitHub hasn't sent this ticket/);
    await p.evaluate(() => { globalThis.__bv_answer__(); globalThis.__bv_tick__(); });
    await until(p, '#ticket-body .md');
    expect(await p.evaluate(() => document.querySelector('#ticket-body h1').textContent)).toBe('Here');
  });
});
