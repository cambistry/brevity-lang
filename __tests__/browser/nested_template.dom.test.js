import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Nested template — an element written inside another.
//
//   content *Text = "initial"
//   @create = () -> <div><h1>Title</h1><p>{{ content }}</p></div>
//
// `create` makes a div (`HTML:div:1`) holding a static <h1> and a reactive <p>.
// A write to `content` updates the <p>, not the <h1>. Both are read back
// through the div's `inner_html`.
// ═══════════════════════════════════════════════════════════════════════════════

async function expectBehavior(actor, ...steps) {
  let postIndex = actor.posts.length;
  for (const step of steps) {
    if (step.input) await actor.sendAsync(step.input);
    else if (step.output) {
      expect(actor.posts[postIndex]).toEqual(step.output);
      postIndex++;
    }
  }
}

describe('nested template — recursive HTML.X dispatch', () => {
  const factorySource = `
    use :div, :p, :h1 = HTML
    content *Text = "initial"
    @bump. = (v: Text) -> { content <- v }
    @create = () -> <div><h1>Title</h1><p>{{ content }}</p></div>
  `;

  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/factory.bv"></script>
    </head><body></body></html>`;

  it('Template() returns a div address; div contains static <h1>Title</h1> and reactive <p>', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    const factory = await page.connectActor('/factory');

    await expectBehavior(factory,
      { input: { id: '1', op: 'create', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', re: '#<HTML:div:1>' }) },
    );

    const div = await page.connectActor('HTML:div:1');
    await expectBehavior(div,
      { input: { id: 'q1', op: 'inner_html' } },
      { output: expect.objectContaining({
        re: expect.stringMatching(/<h1>Title<\/h1>.*<p>initial<\/p>/),
      }) },
    );
  });

  it('mutating @content updates the nested <p>, not the <h1>', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    const factory = await page.connectActor('/factory');

    await factory.sendAsync({ id: '1', op: 'create', fr: 'caller' });

    await factory.sendAsync({
      id: '2',
      op: { 'bump.': { v: 'updated' } },
      'ty': { v: 'Text' },
      fr: 'caller',
    });

    const div = await page.connectActor('HTML:div:1');
    await expectBehavior(div,
      { input: { id: 'q1', op: 'inner_html' } },
      { output: expect.objectContaining({
        re: expect.stringMatching(/<h1>Title<\/h1>.*<p>updated<\/p>/),
      }) },
    );
  });

  it('HTML.p is a cousin actor under the HTML subsystem, reachable at HTML p 1', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    const factory = await page.connectActor('/factory');

    await factory.sendAsync({ id: '1', op: 'create', fr: 'caller' });

    const p = await page.connectActor('HTML:p:1');
    await expectBehavior(p,
      { input: { id: 'q1', op: 'inner_html' } },
      { output: expect.objectContaining({ re: 'initial' }) },
    );
  });
});
