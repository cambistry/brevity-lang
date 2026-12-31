import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// A call on a dependency's reply that is an actor (`document.body()`, an element), chained where it
// stands: the reply waited for, the call sent to the actor it is, as when it's bound first. At file
// level and in a handler.
describe('a chained call on a dependency\'s reply that is an actor', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" id="main">
    content Text = document.body().inner_html()
    @read = { return document.body().inner_html() }
    </script>
    </head><body>Hello</body></html>`;

  it('reaches the actor, at file level and in a handler', async () => {
    const page = await loadPage(html);
    const replies = [];
    await page.register('t', msg => replies.push(msg));

    await page.send({ id: '1', test: { get: '~content' }, fr: 't', to: 'script#main' });
    await page.send({ id: '2', op: 'read', fr: 't', to: 'script#main' });

    expect(replies).toEqual([
      { id: '1', 'ty': 'Text', re: 'Hello', fr: 'script#main', to: 't' },
      { id: '2', 'ty': 'Text', re: 'Hello', fr: 'script#main', to: 't' },
    ]);
  });
});
