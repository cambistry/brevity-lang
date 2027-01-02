import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// `Markdown`, a service of the browser as `Storage` is: `html(text)` replies the text's HTML, GitHub's
// flavour, made safe to set as an element's `inner_html`. A script, an element's handler and a
// `javascript:` link are taken out; the text's characters, a backslash's included, are kept.
const html = `
  <html>
  <head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/md.bv"></script>
  </head>
  <body></body>
  </html>
`;

const md = `use document
use Markdown
use :div = HTML
shown = <div id="shown"></div>
document.body().append!(shown)
@html = (text Text) -> {
  h Text = Markdown.html(text)
  return h
}
@show! = (text Text) -> {
  shown.inner_html <- Markdown.html(text)
}
`;

const sources = { '/md.bv': md };
// Markdown loads its converter at its first call, so a reply waits on that, however long it takes.

describe('browser Markdown — html', () => {
  it('replies a text\'s HTML: headings, emphasis, code, lists and tables', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/md');
    await actor.sendAsync({ id: '1', op: { html: '## Then\n\n**a** *b* `c \\\\ d`\n\n- e\n- f\n\n| g |\n|---|\n| h |\n' }, ty: 'Text' });
    await page.drainUntil(() => actor.posts.length > 0);
    expect(actor.posts).toEqual([{
      id: '1',
      re: '<h2>Then</h2>\n<p><strong>a</strong> <em>b</em> <code>c \\\\ d</code></p>\n<ul>\n<li>e</li>\n<li>f</li>\n</ul>\n<table>\n<thead>\n<tr>\n<th>g</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>h</td>\n</tr>\n</tbody></table>\n',
      ty: 'Text',
      fr: '/md',
      to: '__connect_/md',
    }]);
  });

  it('takes out a script, a handler and a javascript: link, and the rest set as inner_html shows', async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/md');
    await actor.sendAsync({ id: '1', op: { 'show!': '<script>window.ran = 1</script>\n\n<img src="x" onerror="window.ran = 2"> [a](javascript:window.ran=3) <b>bold</b>' }, ty: 'Text' });
    await page.waitFor(() => document.getElementById('shown').innerHTML !== '');
    expect(await page.evaluate(() => [document.getElementById('shown').innerHTML, window.ran ?? null]))
      .toEqual(['<p><img src="x"> <a>a</a> <b>bold</b></p>\n', null]);
  });
});
