import { compileActor } from '../helpers.js';
import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';
import { domDocument as HTML_MANIFEST } from '../../src/codegen/browser/runtime.js';

// ═══════════════════════════════════════════════════════════════════════════════
// onclick event handler — `onclick={ expr }` on a DOM element
//
// Q1: Does the DOM element wire message include onclick when onclick={} is used?
//     → compileActor / expectEmission (no browser required)
//
// Q2: Does a real DOM click fire the handler, update state, and reflect in DOM?
//     → loadPage + page.evaluate click via Playwright
//
// First pass: click only, no event payload.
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

// ── Q1: Wire shape ──────────────────────────────────────────────────────────
//
// onclick={ expr } on a DOM element synthesizes a closure @N and emits
// onclick: '#<main:create:@N>' flat in the construction payload — same position as
// regular attrs, distinguished by key name (on* prefix).

describe('Q1: onclick wire encoding', () => {
  it('onclick on empty element emits onclick closure address', async () => {
    const script = `
      use HTML::div
      count *Integer = 0
      @create = () -> <div onclick={ count <- count + 1 }></div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: [], onclick: '#<main:create:@0>' } },
        to: 'HTML:div',
      }) },
    );
  });

  it('onclick with static text child', async () => {
    const script = `
      use HTML::div
      count *Integer = 0
      @create = () -> <div onclick={ count <- count + 1 }>click me</div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: ['click me'], onclick: '#<main:create:@0>' } },
        to: 'HTML:div',
      }) },
    );
  });

  it('onclick with reactive child — child gets @0, onclick gets @1', async () => {
    const script = `
      use HTML::div
      count *Integer = 0
      @create = () -> <div onclick={ count <- count + 1 }>{{ count }}</div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: ['#<main:create:@0>'], onclick: '#<main:create:@1>' } },
        to: 'HTML:div',
      }) },
    );
  });

  it('element without onclick has no onclick field', async () => {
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

  it('onclick alongside a literal attr', async () => {
    const script = `
      use HTML::div
      count *Integer = 0
      @create = () -> <div class="counter" onclick={ count <- count + 1 }></div>
    `;
    await expectEmission(script,
      { input: { id: '1', op: 'create', fr: 'c' } },
      { output: expect.objectContaining({
        op: { $new: { children: [], class: 'counter', onclick: '#<main:create:@0>' } },
        to: 'HTML:div',
      }) },
    );
  });
});

// ── Q2: Real DOM click fires the handler ────────────────────────────────────

describe('Q2: click in real DOM', () => {
  const factorySource = `
    use document
    use HTML::div
    count *Integer = 0
    el = <div onclick={ count <- count + 1 }>{{ count }}</div>
    body = document.body()
    body.append!(el)
  `;

  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/factory.bv"></script>
    </head><body></body></html>`;

  async function clickAndSettle(page, selector) {
    await page.evaluate(async (sel) => {
      document.querySelector(sel).click();
      await new Promise(r => setTimeout(r, 0));
      await new Promise(r => setTimeout(r, 0));
    }, selector);
  }

  it('element shows initial count of 0', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    const text = await page.evaluate(() => document.querySelector('div').textContent);
    expect(text).toBe('0');
  });

  it('clicking div fires handler and updates count to 1', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    await clickAndSettle(page, 'div');
    const text = await page.evaluate(() => document.querySelector('div').textContent);
    expect(text).toBe('1');
  });

  it('clicking three times increments count to 3', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': factorySource } });
    await clickAndSettle(page, 'div');
    await clickAndSettle(page, 'div');
    await clickAndSettle(page, 'div');
    const text = await page.evaluate(() => document.querySelector('div').textContent);
    expect(text).toBe('3');
  });
});

// ── Q3: External set on host ref cell updates DOM ───────────────────────────
//
// `@count *Integer = 0` declares a public ref cell. An outside actor sends
// `{ op: { $set: v }, to: 'fileaddr:count' }` — no click, no internal
// handler — and the reactive template closure re-evaluates.

describe('Q3: external set on host ref cell', () => {
  const constructorSource = `
    use document
    use HTML::div
    @count *Integer = 0
    el = <div>{{ @count }}</div>
    body = document.body()
    body.append!(el)
  `;

  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/factory.bv"></script>
    </head><body></body></html>`;

  it('element shows initial count of 0', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': constructorSource } });
    const text = await page.evaluate(() => document.querySelector('div').textContent);
    expect(text).toBe('0');
  });

  it('external set on @count updates DOM to 1', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': constructorSource } });
    await page.send({ id: '1', op: { $set: 1 }, to: '/factory:count', fr: 'test', 'ty': 'Integer' });
    const text = await page.evaluate(() => document.querySelector('div').textContent);
    expect(text).toBe('1');
  });

  it('external set on @count updates DOM to 5', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': constructorSource } });
    await page.send({ id: '1', op: { $set: 5 }, to: '/factory:count', fr: 'test', 'ty': 'Integer' });
    const text = await page.evaluate(() => document.querySelector('div').textContent);
    expect(text).toBe('5');
  });
});

// ── Q4: A handler writes a public cell ──────────────────────────────────────
//
// `@clicks <- …` in a handler, as in a function body (operators/actor_entries): a public
// counter, read and set from outside, and clicked.

describe('Q4: a handler writing a public cell', () => {
  const source = `
    use document
    use HTML::div
    @clicks *Integer = 0
    el = <div onclick={ @clicks <- @clicks + 1 }>{{ @clicks }}</div>
    body = document.body()
    body.append!(el)
  `;

  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/factory.bv"></script>
    </head><body></body></html>`;

  it('a click writes it, after a set from outside', async () => {
    const page = await loadPage(html, { sources: { '/factory.bv': source } });
    await page.send({ id: '1', op: { $set: 5 }, to: '/factory:clicks', fr: 'test', 'ty': 'Integer' });
    await page.evaluate(async () => {
      document.querySelector('div').click();
      await new Promise(r => setTimeout(r, 0));
      await new Promise(r => setTimeout(r, 0));
    });
    const text = await page.evaluate(() => document.querySelector('div').textContent);
    expect(text).toBe('6');
  });
});
