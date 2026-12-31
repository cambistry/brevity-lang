import { compileActor } from '../helpers.js';
import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';
import { domDocument as HTML_MANIFEST } from '../../src/codegen/browser/runtime.js';

// ═══════════════════════════════════════════════════════════════════════════════
// HTML element attributes — `attr="value"` and `attr={ expr }` syntax
//
// Four questions, in order of directness:
//
//   Q1: Does a real DOM element get the right literal attribute in the browser?
//       → loadPage + page.evaluate() via Playwright.
//
//   Q2: Does the Wire message encode non-reactive attrs as bare values in the
//       wire `attrs` field? → compileActor / expectEmission.
//
//   Q3: Does the Wire message encode reactive attrs as closure addresses?
//       → compileActor / expectEmission.
//
//   Q4: Does subscribing to a reactive attr closure return the current value,
//       and does a dep change replay the subscription?
//       → compileActor / expectEmission, no real DOM required.
//
// Plus an end-to-end integration test: create → initial attribute → bump →
// updated attribute, observed in the real DOM via Playwright.
// ═══════════════════════════════════════════════════════════════════════════════

async function expectEmission(script, ...steps) {
  const compiled = await compileActor(script, {
    compileOptions: {
      remotes: [{ path: 'HTML', service: HTML_MANIFEST }],
      selfAddr: 'main',
    },
  });
  const actor = await compiled.spawn();
  let postIndex = actor.posts.length;
  for (const step of steps) {
    if (step.input) await actor.sendAsync(step.input);
    else if (step.output) {
      expect(actor.posts[postIndex]).toEqual(step.output);
      postIndex++;
    }
  }
}

// ── Q1: Real DOM — literal attr visible via Playwright ──────────────────────

describe('Q1: literal attr on real DOM element', () => {
  it('class="card" is set on the element in the browser', async () => {
    const html = `<html><head>
      <script type="module" src="/src/codegen/browser/brevity.js"></script>
      <script type="text/brevity">
      body = document.body()
      body.append!(<div class="card">hello</div>)
      </script>
      </head><body></body></html>`;
    const page = await loadPage(html);
    const cls = await page.evaluate(() => document.querySelector('div').getAttribute('class'));
    expect(cls).toBe('card');
  });

  it('multiple literal attrs are all set on the element', async () => {
    const html = `<html><head>
      <script type="module" src="/src/codegen/browser/brevity.js"></script>
      <script type="text/brevity">
      body = document.body()
      body.append!(<div id="root" class="card"></div>)
      </script>
      </head><body></body></html>`;
    const page = await loadPage(html);
    const id = await page.evaluate(() => document.querySelector('div').getAttribute('id'));
    const cls = await page.evaluate(() => document.querySelector('div').getAttribute('class'));
    expect(id).toBe('root');
    expect(cls).toBe('card');
  });

  it("an element built in append!'s arg is appended as a bound one is", async () => {
    const html = `<html><head>
      <script type="module" src="/src/codegen/browser/brevity.js"></script>
      <script type="text/brevity">
      use document
      use :div = HTML
      body = document.body()
      body.append!(div(id: "a"))
      d = div(id: "b")
      body.append!(d)
      </script>
      </head><body></body></html>`;
    const page = await loadPage(html);
    expect(await page.evaluate(() => [...document.querySelectorAll('div')].map(e => e.getAttribute('id')))).toEqual(['a', 'b']);
  });
});

// ── data: a Map[Text, Text], each entry a data-* attribute ──────────────────
// (notes/map-and-collection-literals-2026-12-26.md). On the wire, the Map's [k, v] pairs, one
// entry its pair alone.

describe('data: a Map of data-* attributes on the element', () => {
  it('each entry is a data-* attribute, of several entries and of one', async () => {
    const html = `<html><head>
      <script type="module" src="/src/codegen/browser/brevity.js"></script>
      <script type="text/brevity">
      use document
      use HTML::div
      body = document.body()
      two = div(id: "two", data: { "role" => "main", "x" => "1 #<a>" })
      one = div(id: "one", data: { "only" => "yes" })
      body.append!(two)
      body.append!(one)
      </script>
      </head><body></body></html>`;
    const page = await loadPage(html);
    const attrs = await page.evaluate(() => [...document.querySelectorAll('div')].map(d => [d.id, d.dataset.role, d.dataset.x, d.dataset.only]));
    expect(attrs).toEqual([['two', 'main', '1 #<a>', undefined], ['one', undefined, undefined, 'yes']]);
  });
});

// ── Q2: Wire shape — non-reactive attrs as bare values ─────────────────────

describe('Q2: non-reactive attr wire encoding', () => {
  it('literal string attr="value" encodes in wire attrs as bare string', async () => {
    const script = `
      use HTML::div
      @create = () -> <div class="basic"></div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: [], class: 'basic' } },
        to: 'HTML:div',
      }) },
    );
  });

  it('multiple literal attrs encode as a flat attrs object', async () => {
    const script = `
      use HTML::div
      @create = () -> <div id="main" class="card"></div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: [], id: 'main', class: 'card' } },
        to: 'HTML:div',
      }) },
    );
  });

  it('literal attr with static children', async () => {
    const script = `
      use HTML::div
      @create = () -> <div class="static">hello</div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: ['hello'], class: 'static' } },
        to: 'HTML:div',
      }) },
    );
  });

  it('element without attrs omits the attrs field', async () => {
    const script = `
      use HTML::div
      @create = () -> <div>hello</div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: ['hello'] } },
        to: 'HTML:div',
      }) },
    );
  });
});

// ── Q3: Wire shape — reactive attrs as closure addresses ────────────────────

describe('Q3: reactive attr wire encoding as closure address', () => {
  it('reactive Text ref encodes as #<main:create:@0> in attrs', async () => {
    const script = `
      use HTML::div
      cls *Text = "active"
      @create = () -> <div class={ cls }></div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: [], class: '#<main:create:@0>' } },
        to: 'HTML:div',
      }) },
    );
  });

  it('mixed literal and reactive attrs: literal inline, reactive as address', async () => {
    const script = `
      use HTML::div
      cls *Text = "active"
      @create = () -> <div id="root" class={ cls }></div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: [], id: 'root', class: '#<main:create:@0>' } },
        to: 'HTML:div',
      }) },
    );
  });

  // Children interps are synthesized before attr interps, so a reactive child
  // gets @0 and a reactive attr gets @1.
  it('reactive child (@0) and reactive attr (@1) get distinct addresses', async () => {
    const script = `
      use HTML::div
      label *Text = "hello"
      cls *Text = "active"
      @create = () -> <div class={ cls }>{{ label }}</div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: ['#<main:create:@0>'], class: '#<main:create:@1>' } },
        to: 'HTML:div',
      }) },
    );
  });
});

// ── Q4: Reactive attr subscription protocol ────────────────────────────────
//
// Once @create emits the closure address in attrs, the address is independently
// subscribable. A dep change replays the subscription with the same id.

describe('Q4: reactive attr closure subscription', () => {
  it('subscribe to reactive attr closure returns current value', async () => {
    const script = `
      use HTML::div
      cls *Text = "active"
      @create = () -> <div class={ cls }></div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: [], class: '#<main:create:@0>' } },
        to: 'HTML:div',
      }) },
      { input: { id: 'sub1', op: '$sub', to: ':create:@0', fr: 'c' } },
      { output: expect.objectContaining({ id: 'sub1', re: 'active' }) },
    );
  });

  it('dep change replays subscription with new value', async () => {
    const script = `
      use HTML::div
      cls *Text = "active"
      @bump. = (v: Text) -> { cls <- v }
      @create = () -> <div class={ cls }></div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: [], class: '#<main:create:@0>' } },
        to: 'HTML:div',
      }) },
      { input: { id: 'sub1', op: '$sub', to: ':create:@0', fr: 'c' } },
      { output: expect.objectContaining({ id: 'sub1', re: 'active' }) },
      { input: { id: 'b1', op: { 'bump.': { v: 'highlighted' } }, 'ty': { v: 'Text' }, fr: 'c' } },
      { output: expect.objectContaining({ id: 'sub1', re: 'highlighted' }) },
    );
  });

  it('multiple dep changes each replay the subscription', async () => {
    const script = `
      use HTML::div
      cls *Text = "a"
      @bump. = (v: Text) -> { cls <- v }
      @create = () -> <div class={ cls }></div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: [], class: '#<main:create:@0>' } },
        to: 'HTML:div',
      }) },
      { input: { id: 'sub1', op: '$sub', to: ':create:@0', fr: 'c' } },
      { output: expect.objectContaining({ id: 'sub1', re: 'a' }) },
      { input: { id: 'b1', op: { 'bump.': { v: 'b' } }, 'ty': { v: 'Text' }, fr: 'c' } },
      { output: expect.objectContaining({ id: 'sub1', re: 'b' }) },
      { input: { id: 'b2', op: { 'bump.': { v: 'c' } }, 'ty': { v: 'Text' }, fr: 'c' } },
      { output: expect.objectContaining({ id: 'sub1', re: 'c' }) },
    );
  });
});

// ── Integration: full reactive loop through real DOM ───────────────────────
//
// A Brevity script creates an element with a reactive class attr and appends
// it to body. The initial value is applied synchronously before @create
// resolves. @bump changes the ref; the subscription replays; the DOM updates.

describe('integration: reactive attr in real DOM', () => {
  const factorySource = `
    use document
    use HTML::div
    cls *Text = "initial"
    el = <div class={ cls }>content</div>
    body = document.body()
    body.append!(el)
    @bump. = (v: Text) -> { cls <- v }
  `;

  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/factory.bv"></script>
    </head><body></body></html>`;

  it('element has initial class attribute after create', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    const cls = await page.evaluate(() => document.querySelector('div').getAttribute('class'));
    expect(cls).toBe('initial');
  });

  it('@bump updates class attribute in real DOM', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    const factory = await page.connectActor('/factory');

    await factory.sendAsync({
      id: 'b1',
      op: { 'bump.': { v: 'updated' } },
      'ty': { v: 'Text' },
      fr: 'caller',
    });

    const cls = await page.evaluate(() => document.querySelector('div').getAttribute('class'));
    expect(cls).toBe('updated');
  });
});
