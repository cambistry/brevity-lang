import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// ═══════════════════════════════════════════════════════════════════════════════
// External script src — load .bv file via src attribute
// ═══════════════════════════════════════════════════════════════════════════════

describe('browser external script — src attribute', () => {
  const html = `
    <html>
    <head>
      <script type="module" src="/src/codegen/browser/brevity.js"></script>
      <script type="text/brevity" src="/app.bv"></script>
    </head>
    <body></body>
    </html>
  `;

  it('fetches .bv source and runs the actor', async () => {
    const page = await loadPage(html, { sources: { '/app.bv': `x *Integer = 42` } });
    const replies = [];
    await page.register('t', msg => replies.push(msg));

    await page.send({ id: '1', test: { get: '~x' }, from: 't', to: '/app' });

    expect(replies).toEqual([
      { id: '1', 'ty': ['Integer'], re: [42], from: '/app', to: 't' },
    ]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// External script src — explicit document DI via <:document *>
// ═══════════════════════════════════════════════════════════════════════════════

describe('browser external script — explicit document DI', () => {
  const html = `
    <html>
    <head>
      <script type="module" src="/src/codegen/browser/brevity.js"></script>
      <title>Page Title</title>
      <script type="text/brevity" src="/app.bv"></script>
    </head>
    <body></body>
    </html>
  `;

  it('reads document.title() when the .bv file requests <:document>', async () => {
    const page = await loadPage(html, {
      sources: { '/app.bv': `use document\nti Text = document.title()\n` },
    });
    const replies = [];
    await page.register('t', msg => replies.push(msg));

    await page.send({ id: '1', test: { get: '~ti' }, from: 't', to: '/app' });

    expect(replies).toEqual([
      { id: '1', 'ty': ['Text'], re: ['Page Title'], from: '/app', to: 't' },
    ]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// External script src — HTML mutation visible to Playwright
// ═══════════════════════════════════════════════════════════════════════════════

describe('browser external script — append! to body', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/app.bv"></script>
    </head><body></body></html>`;

  it('appends to the HTML from a fetched .bv file', async () => {
    const page = await loadPage(html, {
      sources: {
        '/app.bv': `use document
use :p = HTML
body = document.body()
body.append!(<p>From file</p>)
`,
      },
    });
    const bodyHTML = await page.evaluate(() => document.body.innerHTML);
    expect(bodyHTML).toBe('<p>From file</p>');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// External script src — its address is its path as a `use` writes it
// ═══════════════════════════════════════════════════════════════════════════════

describe('browser external script — addressed by its path, without its extension', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/lib.bv"></script>
    <script type="text/brevity" src="/app.bv"></script>
    </head><body></body></html>`;

  it('a `use` of "/lib" reaches the script loaded from /lib.bv', async () => {
    const page = await loadPage(html, {
      sources: {
        '/lib.bv': `
@seven = () -> 7
`,
        '/app.bv': `
use Lib = "/lib" as {
  seven () -> (Integer)
}
@ask = { x Integer = Lib.seven(); return x }
`,
      },
    });
    const replies = [];
    await page.register('t', msg => replies.push(msg));

    await page.send({ id: '1', op: 'ask', from: 't', to: '/app' });
    await page.evaluate(() => new Promise(r => setTimeout(r, 50)));

    expect(replies).toEqual([
      { id: '1', 'ty': ['Integer'], re: [7], from: '/app', to: 't' },
    ]);
  });
});
