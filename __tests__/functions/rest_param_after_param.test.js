import { expectBehavior } from '../helpers.js';

// A handler with a rest param after another param builds, and is called by the tags of the
// params before the rest: whatever comes after them, named args among it, is the rest's. A branch
// that doesn't read the rest replies as any other. What the rest holds (the args whole, or those
// after the params before it) is `a-rest-param-after-another-param`'s.
describe('a rest param after another param', () => {
  const script = `
    @guarded = (n Integer, ...xs) -> {
      if n > 0 { return xs }
      return 0
    }
    @first = (n Integer, ...xs) -> n
    C = *() -> {
      @g = (n Integer, ...xs) -> {
        if n > 0 { return 1 }
        return 0
      }
    }
    @viaClass = (n Integer) -> { return C().g(n, "x") }
  `;

  it('a branch that reads the param before it alone', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guarded: [0, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
    );
  });

  it('more args after it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guarded: [0, 'x', 'y'] }, ty: ['Integer', 'Text', 'Text'], fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
    );
  });

  it('a named arg after it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guarded: [0, { k: 'x' }] }, ty: ['Integer', { k: 'Text' }], fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
    );
  });

  it('the param before it mistyped is unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guarded: ['a', 'x'] }, ty: ['Text', 'Text'], fr: 'c' } },
      { output: { id: '1', ex: { guarded: 'unhandled' }, to: 'c' } },
    );
  });

  it('a tail reading the param before it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { first: [3, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it("a class's function", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaClass: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
    );
  });
});
