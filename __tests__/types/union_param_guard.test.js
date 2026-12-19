import { expectBehavior } from '../helpers.js';

// A handler of a union param whose body leaves early: each path's reply is tagged by the value it
// returns, the guard's and the tail's alike.
describe('a guard in a handler of a union param', () => {
  const script = `
    @guard = (x Integer | Float) -> {
      if (x > 100) { return x }
      return x
    }
    @named = (x Integer | Float) -> {
      if (x > 100) { return big: x }
      return small: x
    }
  `;

  it('the guard\'s reply and the tail\'s, each by its value\'s kind', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guard: 4 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Float', to: 'c' } },
      { input: { id: '2', op: { guard: 150 }, ty: 'Float', fr: 'c' } },
      { output: { id: '2', re: 150, ty: 'Float', to: 'c' } },
      { input: { id: '3', op: { guard: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { guard: 200 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 200, ty: 'Integer', to: 'c' } },
    );
  });

  it('named replies too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { named: 4 }, ty: 'Float', fr: 'c' } },
      { output: { id: '1', re: { small: 4 }, ty: { small: 'Float' }, to: 'c' } },
      { input: { id: '2', op: { named: 200 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: { big: 200 }, ty: { big: 'Integer' }, to: 'c' } },
    );
  });
});
