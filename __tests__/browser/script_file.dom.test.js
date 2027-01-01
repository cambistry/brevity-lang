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

    await page.send({ id: '1', test: { get: '~x' }, fr: 't', to: '/app' });

    expect(replies).toEqual([
      { id: '1', 'ty': 'Integer', re: 42, fr: '/app', to: 't' },
    ]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// External script src — explicit document DI via `use document`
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

  it('reads document.title() when the .bv file requests `use document`', async () => {
    const page = await loadPage(html, {
      sources: { '/app.bv': `use document\nti Text = document.title()\n` },
    });
    const replies = [];
    await page.register('t', msg => replies.push(msg));

    await page.send({ id: '1', test: { get: '~ti' }, fr: 't', to: '/app' });

    expect(replies).toEqual([
      { id: '1', 'ty': 'Text', re: 'Page Title', fr: '/app', to: 't' },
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
use HTML::p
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

    await page.send({ id: '1', op: 'ask', fr: 't', to: '/app' });
    await page.evaluate(() => new Promise(r => setTimeout(r, 50)));

    expect(replies).toEqual([
      { id: '1', 'ty': 'Integer', re: 7, fr: '/app', to: 't' },
    ]);
  });
});

// A script reads the scripts the page loaded before it as a file reads the files it uses: by its
// path from its own (`./lib`, `../lib`), with no interface written, their terms included.
describe('browser external scripts — one uses another by its path from its own', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/site/lib.bv"></script>
    <script type="text/brevity" src="/site/page/app.bv"></script>
    <script type="text/brevity" src="/site/page/near.bv"></script>
    </head><body></body></html>`;
  const sources = {
    '/site/lib.bv': `
term Pair(a: Text, b: Integer)
@seven = () -> 7
@pair = (s Text) -> Pair(a: s, b: 2)
`,
    '/site/page/app.bv': `
use Lib = "../lib"
@ask = () -> {
  p Lib::Pair = Lib.pair("q")
  return Lib.seven(), p.a, p.b
}
`,
    '/site/page/near.bv': `
use App = "./app"
@ask = () -> {
  n Integer, a Text, b Integer = ...App.ask()
  return n + b, a
}
`,
  };

  it('`../lib` and `./app` reach the scripts at those paths, their types read from them', async () => {
    const page = await loadPage(html, { sources });
    const replies = [];
    await page.register('t', msg => replies.push(msg));
    await page.send({ id: '1', op: 'ask', fr: 't', to: '/site/page/app' });
    await page.send({ id: '2', op: 'ask', fr: 't', to: '/site/page/near' });
    await page.evaluate(() => new Promise(r => setTimeout(r, 100)));
    expect(replies).toEqual([
      { id: '1', re: [7, 'q', 2], ty: ['Integer', 'Text', 'Integer'], fr: '/site/page/app', to: 't' },
      { id: '2', re: [9, 'q'], ty: ['Integer', 'Text'], fr: '/site/page/near', to: 't' },
    ]);
  });
});
