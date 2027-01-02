import { expectBehavior } from '../helpers.js';

// A function value in a Map or a List of Anything goes out as itself, its address under its own
// `%f` tag, and is called as one when taken out.
describe('a function value in a collection of Anything', () => {
  const script = `
    @m = {
      m Map[Text, Anything] = { "a" => (x Integer) : Integer -> x }
      return m
    }
    @l = {
      l List[Anything] = [(x Integer) : Integer -> x]
      return l
    }
    @called = {
      l List[Anything] = [(x Integer) : Integer -> x + 1]
      g (Integer) -> (Integer) = List.at(l, 0) as Anything
      return g(2)
    }
  `;

  it('in a Map, is its tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'm', fr: 'c' } },
      { output: { id: '1', re: ['a', '#<:m:@0>'], ty: ['%t', 'Map', ['Text', ['%f', { args: ['Integer'], re: ['Integer'], writes: false }]]], to: 'c' } });
  });

  it('in a List, is its tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'l', fr: 'c' } },
      { output: { id: '1', re: '#<:l:@0>', ty: ['%t', 'List', ['%f', { args: ['Integer'], re: ['Integer'], writes: false }]], to: 'c' } });
  });

  it('taken out of a List, is called', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'called', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } });
  });
});
