import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';
import { compileSource } from '../helpers.js';
import { documentDocument, jsDocument } from '../../src/codegen/browser/runtime.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Arbitrary JavaScript is its own grant: `use :eval = JS`. `eval` runs a JS string at
// global scope and replies its stringified result. `document` grants no eval, so a
// file that can run anything says so in its header.
// ═══════════════════════════════════════════════════════════════════════════════

describe('browser inline script — JS eval', () => {
  const html = `
    <html>
    <head>
      <script type="module" src="/src/codegen/browser/brevity.js"></script>
      <script type="text/brevity" id="main">
        use :eval = JS
        @run = { x Text = eval("1 + 2"); return x }
      </script>
    </head>
    <body></body>
    </html>
  `;

  it('evaluates a JS expression and returns its stringified value', async () => {
    const page = await loadPage(html);
    const replies = [];
    await page.register('t', msg => replies.push(msg));

    await page.send({ id: '1', op: 'run', from: 't', to: 'script#main' });
    await page.evaluate(() => new Promise(r => setTimeout(r, 20)));

    expect(replies).toEqual([
      { id: '1', 'ty': ['Text'], re: ['3'], from: 'script#main', to: 't' },
    ]);
  });
});

describe('browser inline script — JS eval reads page state', () => {
  const html = `
    <html>
    <head>
      <script type="module" src="/src/codegen/browser/brevity.js"></script>
      <title>Hello Eval</title>
      <script type="text/brevity" id="main">
        use :eval = JS
        @run = { x Text = eval("document.title"); return x }
      </script>
    </head>
    <body></body>
    </html>
  `;

  it('runs at global scope and can reach DOM globals', async () => {
    const page = await loadPage(html);
    const replies = [];
    await page.register('t', msg => replies.push(msg));

    await page.send({ id: '1', op: 'run', from: 't', to: 'script#main' });
    await page.evaluate(() => new Promise(r => setTimeout(r, 20)));

    expect(replies).toEqual([
      { id: '1', 'ty': ['Text'], re: ['Hello Eval'], from: 'script#main', to: 't' },
    ]);
  });
});

describe('document grants no eval', () => {
  const remotes = [{ path: 'document', service: documentDocument }, { path: 'JS', service: jsDocument }];

  it('document.eval is not a function of document', () => {
    expect(() => compileSource(`
      use document
      result Text = document.eval("1 + 2")
    `, { remotes })).toThrow(/'document' has no function 'eval'/);
  });
});
