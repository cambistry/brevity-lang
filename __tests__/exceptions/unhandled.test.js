import { expectBehavior } from '../helpers.js';

describe('unhandled op', () => {
  const script = `
    @hello = () -> answer: "world"
    @inc = (x: Integer) -> bigger: x + 1
  `;

  it('string op with no matching function → ex unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'goodbye', fr: 'c' } },
      { output: { id: '1', ex: { 'goodbye': 'unhandled' }, to: 'c' } },
    );
  });

  it('object op with no matching function → ex unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { compute: { x: 5 } }, 'ty': { x: 'Integer' }, fr: 'c' } },
      { output: { id: '2', ex: { 'compute': 'unhandled' }, to: 'c' } },
    );
  });

  // A call object's key is data: one naming an object's own property is an op like any other.
  it('a call named __proto__, constructor or toString → ex unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: { ['__proto__']: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '5', ex: { ['__proto__']: 'unhandled' }, to: 'c' } },
      { input: { id: '6', op: { constructor: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '6', ex: { constructor: 'unhandled' }, to: 'c' } },
      { input: { id: '7', op: { toString: 1 }, 'ty': 'Integer', fr: 'c' } },
      { output: { id: '7', ex: { toString: 'unhandled' }, to: 'c' } },
    );
  });

  it('multi-function actor — unrecognised op → ex unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'nope', fr: 'c' } },
      { output: { id: '3', ex: { 'nope': 'unhandled' }, to: 'c' } },
    );
  });

  it('multi-function actor — recognised op replies normally', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: { inc: { x: 5 } }, 'ty': { x: 'Integer' }, fr: 'c' } },
      { output: { id: '4', 'ty': { bigger: 'Integer' }, re: { bigger: 6 }, to: 'c' } },
    );
  });
});
