import { expectBehavior, compileSource } from '../helpers.js';

// A tuple held at file level is taken apart as a local tuple is: its positional values by place,
// its named ones by name.

const script = `
  ...held = (1, n: 2)
  @direct = {
    a Integer, n: Integer = held
    return a + n
  }
`;

describe('a tuple held at file level, destructured', () => {
  it('held at file level', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'direct', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});
