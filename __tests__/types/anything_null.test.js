import { expectBehavior } from '../helpers.js';

// `Anything` holds any value but null; `Anything?` holds null too
// (notes/map-and-collection-literals-2026-12-26.md). An arg's tag is a claim, checked as it
// arrives; an `Anything?` replied is tagged by the value it holds, as any `T?` is.

describe('Anything and null — runtime', () => {
  const script = `
    @take = (a Anything) -> 1
    @maybe = (a Anything?) -> (a as Text?) ?? "none"
    @echo = (a Anything?) : Anything? -> a
  `;

  it('an Anything param takes a value, and not null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { take: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { take: null }, ty: 'null', fr: 'c' } },
      { output: { id: '2', ex: { take: 'unhandled' }, to: 'c' } },
    );
  });

  it('an Anything? param takes null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { maybe: null }, ty: 'null', fr: 'c' } },
      { output: { id: '1', re: 'none', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { maybe: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', re: 'x', ty: 'Text', to: 'c' } },
    );
  });

  it('an Anything? replied is tagged by what it holds', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { echo: null }, ty: 'null', fr: 'c' } },
      { output: { id: '1', re: null, ty: 'null', to: 'c' } },
      { input: { id: '2', op: { echo: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});
