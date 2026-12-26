import { compileSource, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A type name in scope is reserved, so a lone name after a destructure key's
// colon (`key: X = f()`) is the type X when one is in scope, and otherwise the
// local the field binds to. Capitalization plays no part.
// ═══════════════════════════════════════════════════════════════════════════════

describe('destructure — key: X resolves by scope', () => {

  it('key: v binds the local at runtime', async () => {
    await expectBehavior(`
      f = (n Integer) -> { return value: n }
      @go = { value: v Integer = f(7); return result: v }
    `,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 7 }, to: 'c' } },
    );
  });
});

describe('public constant — @x = Name(…) needs a type in scope', () => {
  it('a lowercase type constructs a constant', () => {
    expect(() => compileSource(`
      term pt(Integer)
      @origin = pt(0)
    `)).not.toThrow();
  });
});
