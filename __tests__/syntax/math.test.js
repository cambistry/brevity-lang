import { expectBehavior } from '../helpers.js';

describe('math', () => {
  const script = `
    @inc = (
      x: Integer
    ) -->
      bigger Integer = x + 1
      return :bigger
    end @inc
  `;

  it('integer math — bigger = x + 1', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inc: { x: 5 } }, 'ty': { x: 'Integer' }, fr: 'c' } },
      { output: { id: '1', 'ty': { bigger: 'Integer' }, re: { bigger: 6 }, to: 'c' } },
    );
  });
});
