import { compileActor } from '../helpers.js';
import { domDocument as HTML_MANIFEST } from '../../src/codegen/browser/runtime.js';

// HTML manifest supplied via compileOptions.remotes so `use HTML::div`
// validates. The in-page runtime auto-injects this for <script
// type="text/brevity">-loaded scripts; the test harness path compileActor →
// spawn does not, so we supply it here.

async function expectEmission(script, ...steps) {
  const compiled = await compileActor(script, {
    compileOptions: {
      remotes: [{ path: 'HTML', service: HTML_MANIFEST }],
      // Phase 3: opt in to parent-layer address translation. Without this,
      // posts flow through the harness untouched (raw sender frame). With
      // it, the harness acts as the parent — fills in missing `fr`,
      // prepends selfAddr to local-form `fr`, and rewrites payload
      // `#<:create:@N>` addresses to `#<main:create:@N>`.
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

// ═══════════════════════════════════════════════════════════════════════════════
// Template emission — structured children wire shape.
//
// Templates in handler bodies compile to `$new` ops whose payload carries
// `children`, a List matching the XML Information Set's `[children]` property, tagged as one
// (notes/wire-list-tags-2026-12-10.md): one child travels as itself. Entries are:
//
//   - bare text strings — literal text runs
//   - `#<actor:fn:@N>` address strings — closure subscribers (from `{{ expr }}`
//     interpolations), each a lambda of the function it's written in, numbered
//     in source order there
//   - `#<HTML:tag:N>` address strings — already-live nested element actors
//     (pre-dispatched by the codegen's await chain before the parent)
//
// Addresses in local form (`#<:create:@0>` as the sender emits) get the sender's
// address prepended by the parent routing layer (harness) on outbound —
// `#<main:create:@0>`. Global form (anything not starting with `:` inside the
// angles, even `.` or `@`) is left alone. The discriminator is the leading `:`:
// `:` = local, anything else = global (address_boundary.dom.test.js).
//
// Tests here use a capture-only harness (no HTML responder). Only the first
// outbound `$new` lands in posts before the await chain blocks on a reply;
// end-to-end traversal through nested elements is covered by
// nested_template.dom.test.js and factory_end_to_end.dom.test.js
// which use the real in-page runtime.
// ═══════════════════════════════════════════════════════════════════════════════

describe('template emission — structured children wire shape', () => {
  // ── Baseline: static inner text round-trips as a single text child ──────
  describe('static inner only', () => {
    it('<div>hello</div> emits children: "hello"', async () => {
      const script = `
        use HTML::div
        @create = () -> <div>hello</div>
      `;
      await expectEmission(script,
        { input: { id: '1', op: 'create', fr: 'c' } },
        { output: expect.objectContaining({
          op: { $new: { children: 'hello' } },
          to: 'HTML:div',
        }) },
      );
    });
  });

  // ── Core: single dynamic interpolation → single closure address entry ───
  describe('single dynamic interpolation', () => {
    it('<div>{{ content }}</div> emits children: "#<main:create:@0>"', async () => {
      const script = `
        use HTML::div
        content *Text = "initial"
        @create = () -> <div>{{ content }}</div>
      `;
      await expectEmission(script,
        { input: { id: '1', op: 'create', fr: 'c' } },
        { output: expect.objectContaining({
          op: { $new: { children: '#<main:create:@0>' } },
          to: 'HTML:div',
        }) },
      );
    });
  });

  // ── Mixed: literal text interleaved with a dynamic closure address ──────
  describe('mixed static and dynamic inner', () => {
    it('<div>pre {{ content }} post</div> emits interleaved children', async () => {
      const script = `
        use HTML::div
        content *Text = "middle"
        @create = () -> <div>pre {{ content }} post</div>
      `;
      await expectEmission(script,
        { input: { id: '1', op: 'create', fr: 'c' } },
        { output: expect.objectContaining({
          op: { $new: { children: ['pre ', '#<main:create:@0>', ' post'] } },
          to: 'HTML:div',
        }) },
      );
    });
  });

  // ── Numbering: multiple dynamic slots get distinct numeric addresses ────
  describe('multiple dynamic interpolations', () => {
    it('two adjacent { expr } slots allocate @0 and @1 in source order', async () => {
      const script = `
        use HTML::div
        a *Text = "x"
        b *Text = "y"
        @create = () -> <div>{{ a }}{{ b }}</div>
      `;
      await expectEmission(script,
        { input: { id: '1', op: 'create', fr: 'c' } },
        { output: expect.objectContaining({
          op: { $new: { children: ['#<main:create:@0>', '#<main:create:@1>'] } },
          to: 'HTML:div',
        }) },
      );
    });

    it('dynamic slots separated by literals interleave addresses and text', async () => {
      const script = `
        use HTML::div
        first *Text = "A"
        last *Text = "Z"
        @create = () -> <div>{{ first }} middle {{ last }}</div>
      `;
      await expectEmission(script,
        { input: { id: '1', op: 'create', fr: 'c' } },
        { output: expect.objectContaining({
          op: { $new: { children: ['#<main:create:@0>', ' middle ', '#<main:create:@1>'] } },
          to: 'HTML:div',
        }) },
      );
    });
  });

  // ── Nested elements: pre-dispatched, addresses placed in parent children ─
  //
  // Codegen walks nested DomConstructors with sequential awaits. Each nested
  // `$new` posts before its await resolves; the returned address is placed
  // into the parent's children array. Here the capture-only harness never
  // replies, so only the first pre-dispatch lands in posts — the inner <h1>
  // (source-first nested element). End-to-end nesting (all posts flowing,
  // addresses threading through) is covered by nested_template.dom.test.js.
  describe('nested tags pre-dispatch in source order', () => {
    it('<div><h1>Title</h1><p>{{ content }}</p></div> posts <h1> first', async () => {
      const script = `
        use :div, :h1, :p = HTML
        content *Text = "body"
        @create = () -> <div><h1>Title</h1><p>{{ content }}</p></div>
      `;
      await expectEmission(script,
        { input: { id: '1', op: 'create', fr: 'c' } },
        { output: expect.objectContaining({
          op: { $new: { children: 'Title' } },
          to: 'HTML:h1',
        }) },
      );
    });
  });

  // ── Phase 3: parent fills from, prepends local-form from, rewrites payload
  //
  // The harness is the parent of the spawned actor. It translates outbound
  // messages as they leave the child: fills in `fr` if the child omitted
  // it (selfAddr = 'main' by convention), prepends selfAddr to local-form
  // `fr` values, and rewrites payload local addresses (`#<:create:@N>`) to
  // `#<selfAddr:create:@N>`.
  describe('parent-layer translation on outbound', () => {
    it('a local-form `from` on outbound (the sending function, `:create`) is prefixed with selfAddr', async () => {
      const script = `
        use HTML::div
        content *Text = "x"
        @create = () -> <div>{{ content }}</div>
      `;
      await expectEmission(script,
        { input: { id: '1', op: 'create', fr: 'c' } },
        { output: expect.objectContaining({
          op: { $new: { children: '#<main:create:@0>' } },
          to: 'HTML:div',
          fr: 'main:create',
        }) },
      );
    });

    it('the self address `#<:>` in a reply is promoted to the sender', async () => {
      await expectEmission('a *Integer = 0\n@inc! = (i Integer) -> { a <- a + i }\n',
        { input: { id: '1', op: { 'inc!': 1 }, 'ty': 'Integer', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', re: '#<main>', fr: 'main' }) },
      );
    });
  });

  // ── Integration with Phase 1: the emitted closure is subscribable ───────
  //
  // Once the `$new` op is emitted with `#<:create:@0>` in children, the hole is a
  // real subscribable handler on the enclosing actor, at that address. A caller
  // who has learned the address can subscribe to it directly.
  describe('emitted closure address is independently subscribable', () => {
    it('subscribe to the hole after @create returns the current captured value', async () => {
      const script = `
        use HTML::div
        content *Text = "hello"
        @create = () -> <div>{{ content }}</div>
      `;
      await expectEmission(script,
        { input: { id: '1', op: 'create', fr: 'c' } },
        { output: expect.objectContaining({
          op: { $new: { children: '#<main:create:@0>' } },
          to: 'HTML:div',
        }) },
        { input: { id: '2', op: '$sub', to: ':create:@0', fr: 'c' } },
        { output: expect.objectContaining({ id: '2', re: 'hello', to: 'c' }) },
      );
    });
  });
});
