import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// A function with no params that reads a cell is a closure of the file, `@0` (src/extract_passes.js
// assignClosureAddresses); a live slot at the file's level is a lambda there, numbered past it
// (src/fn_arms.js). Here `bar`'s template and the file's own `<div>` each hold a live `over` of
// `xs`: both show it, and both show it again when it's written.
const source = `
  use document
  use :div, :nav = HTML
  xs *List[Integer] = [1]
  document.body().append!(bar())
  document.body().append!(<div id="d">{ over(xs) (x Integer) -> <div>#{x}</div> }</div>)
  bar = () -> <nav>{ over(xs) (x Integer) -> <div>#{x}</div> }</nav>
  @add! = (x Integer) -> { xs <- List.append(xs, x) }
`;

const html = `<html><head>
  <script type="module" src="/src/codegen/browser/brevity.js"></script>
  <script type="text/brevity" src="/page.bv"></script>
  </head><body></body></html>`;

const shown = (p) => p.evaluate(async () => {
  for (let i = 0; i < 200 && !document.querySelector('#d div'); i++) await new Promise(r => setTimeout(r, 25));
  return [document.querySelector('nav')?.textContent, document.getElementById('d')?.textContent];
});

describe("a closure's slot beside the file's", () => {
  it('each shows the cell, and again once it is written', async () => {
    const p = await loadPage(html, { sources: { '/page.bv': source } });
    expect(await shown(p)).toEqual(['1', '1']);
    const page = await p.connectActor('/page');
    await page.sendAsync({ id: '1', op: { 'add!': 2 }, ty: 'Integer', fr: 'caller' });
    await p.evaluate(() => new Promise(r => setTimeout(r, 200)));
    expect(await shown(p)).toEqual(['12', '12']);
  });
});
