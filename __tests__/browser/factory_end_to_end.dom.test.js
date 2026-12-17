import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// ═══════════════════════════════════════════════════════════════════════════════
// End to end: an element a script makes, its text a reactive hole.
//
//   `{{ content }}` is a closure of `create`'s, at `:create:@0`, so `<div>{{ content }}</div>`
//   sends `$new` to HTML with `children: ['#<:create:@0>']`. Leaving the factory, an address in
//   a message is read from the factory's own: `#</factory:create:@0>`.
//   HTML makes the element and sends `$sub` to `/factory:create:@0`; the closure replies with
//   its value, and HTML sets the text node.
//   A write to `content` runs the closure again, and its new `re` goes to the same
//   subscription: HTML updates the text node.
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

describe('factory end-to-end', () => {
  // A protected cell, `content`, written through a public `@bump.`, as the closure tests
  // (functions/closure_address.test.js) write theirs.
  const factorySource = `
    use HTML::div
    content *Text = "initial"
    @bump. = (v: Text) -> { content <- v }
    @create = () -> <div>{{ content }}</div>
  `;

  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/factory.bv"></script>
    </head><body></body></html>`;

  it('Factory.create returns element address whose text reflects @content', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    const factory = await page.connectActor('/factory');

    // The factory's @create sends `$new` to HTML with children ['#<:create:@0>'], which
    // leaves as ['#</factory:create:@0>']; HTML makes the element, sends `$sub` to
    // `/factory:create:@0`, receives the value ("initial") and sets the text node before
    // the factory's reply (the element's address) reaches the caller.
    await expectBehavior(factory,
      { input: { id: '1', op: 'create', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', re: '#<HTML:div:1>' }) },
    );

    // Query the element's innerHTML — should be the initial @content value.
    const el = await page.connectActor('HTML:div:1');
    await expectBehavior(el,
      { input: { id: 'q1', op: 'inner_html' } },
      { output: expect.objectContaining({ re: 'initial' }) },
    );
  });

  it('a write to content in the factory reaches the element\'s text', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    const factory = await page.connectActor('/factory');

    // Build the element.
    await factory.sendAsync({ id: '1', op: 'create', fr: 'caller' });

    // Mutate content via the public @bump setter.
    await factory.sendAsync({
      id: '2',
      op: { 'bump.': { v: 'updated' } },
      'ty': { v: 'Text' },
      fr: 'caller',
    });

    // Element text should now reflect the new value.
    const el = await page.connectActor('HTML:div:1');
    await expectBehavior(el,
      { input: { id: 'q1', op: 'inner_html' } },
      { output: expect.objectContaining({ re: 'updated' }) },
    );
  });

  it('each write to content updates the element\'s text', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    const factory = await page.connectActor('/factory');

    await factory.sendAsync({ id: '1', op: 'create', fr: 'caller' });

    const el = await page.connectActor('HTML:div:1');

    for (const [seq, value] of [['a', 'first'], ['b', 'second'], ['c', 'third']]) {
      await factory.sendAsync({
        id: seq,
        op: { 'bump.': { v: value } },
        'ty': { v: 'Text' },
        fr: 'caller',
      });
      await expectBehavior(el,
        { input: { id: 'q-' + seq, op: 'inner_html' } },
        { output: expect.objectContaining({ re: value }) },
      );
    }
  });
});
