import { compileActor } from '../helpers.js';

// Perspective translation of `ty` tags.
//
// `ty` is a translated field, like `to` and `fr`, so its tags carry no
// `#<…>`. A tag that starts with `:` is relative (`:Point`, `:Box`, `:`
// alone for "my class"); a parent puts its child in after the `:`, and the
// global boundary replaces the leading `:` with its own address. Any other tag
// is global (`Integer`, `main:Point`) and is left alone. This is the Plover
// convention for addresses too.
//
// This exercises the browser harness's parent-layer translation
// (rewriteLocalAddresses in src/codegen/browser/brevity.js). rust/erlang emit
// the same local form but defer translation to their external Plover host.
// See notes/at-sigil-internal-and-quoted-names-2026-11-12.md.

async function forwardingActor(selfAddr) {
  const compiled = await compileActor(`
    use Sink = "Sink" as {
      take (p: Point) -> ()
    }
    term Point(Integer, Integer)
    @fwd = (
      p: Point
    ) -->
      Sink.take(:p)
      return ()
    end @fwd
  `, { compileOptions: { selfAddr } });
  return compiled.spawn();
}

describe('type authority tag — perspective translation (browser)', () => {
  it('a relative . Name tag gets the boundary address on the way out', async () => {
    const actor = await forwardingActor('main');
    await actor.sendAsync({ id: '1', op: { fwd: { p: [3, 4] } }, fr: 'Tester', 'ty': { p: ':Point' } });
    // The boundary ('main') fills in the leading colon: `:Point` → `main:Point`.
    // Payload stays wire-shaped.
    expect(actor.posts[0]).toEqual(expect.objectContaining({
      op: { take: { p: [3, 4] } },
      to: 'Sink',
      'ty': { p: 'main:Point' },
    }));
  });

  it('without a parent frame the tag stays relative (same-process)', async () => {
    const actor = await forwardingActor(undefined);
    await actor.sendAsync({ id: '1', op: { fwd: { p: [3, 4] } }, fr: 'Tester', 'ty': { p: ':Point' } });
    expect(actor.posts[0]).toEqual(expect.objectContaining({
      'ty': { p: ':Point' },
    }));
  });

  // Two parents: the file actor that made the `@Box` actor, then the harness.
  describe('class tags', () => {
    const source = `
      @Box = () -> *{
        n *Integer = 0

        @bump! = { n <- n + 1 }
        @pair! = {
          n <- n + 1
          return (self, n)
        }
      }
    `;

    it('the reply to #new tags its class, translated to global form', async () => {
      const actor = await (await compileActor(source, { compileOptions: { selfAddr: 'main' } })).spawn();
      await actor.sendAsync({ id: '1', op: '$new', to: ':Box', fr: 'Tester' });
      expect(actor.posts[0]).toEqual(expect.objectContaining({ id: '1', re: '#<main:Box:1>', 'ty': 'main:Box' }));
    });

    it('a self-return leaves out its . tag, and both parents fill it in', async () => {
      const actor = await (await compileActor(source, { compileOptions: { selfAddr: 'main' } })).spawn();
      await actor.sendAsync({ id: '1', op: '$new', to: ':Box', fr: 'Tester' });
      await actor.sendAsync({ id: '2', op: 'bump!', to: ':Box:1', fr: 'Tester' });
      expect(actor.posts[1]).toEqual(expect.objectContaining({ id: '2', re: '#<main:Box:1>', 'ty': 'main:Box' }));
    });

    it('self as one slot of several: both parents fill in the slot and its .', async () => {
      const actor = await (await compileActor(source, { compileOptions: { selfAddr: 'main' } })).spawn();
      await actor.sendAsync({ id: '1', op: '$new', to: ':Box', fr: 'Tester' });
      await actor.sendAsync({ id: '2', op: 'pair!', to: ':Box:1', fr: 'Tester' });
      expect(actor.posts[1]).toEqual(expect.objectContaining({ id: '2', re: ['#<main:Box:1>', 1], 'ty': ['main:Box', 'Integer'] }));
    });
  });
});
