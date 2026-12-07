import { expectBehavior } from '../helpers.js';

// A dependency's name as a value is its address, tagged `*` as any actor is (self_class.test.js:
// `class` replies `#<./c>`, `*`): replied, as a reply's field, or as a body's last line.
describe('a use name as a value', () => {
  const script = `
    use L = "./loud" as { ping () -> (Text) }
    @get = { return L }
    @tail = { L }
    @field = { return l: L, n: 1 }
    @named = { return :L }
  `;

  it('is its address, tagged as an actor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', from: 'c' } },
      { output: { id: '1', re: ['#<./loud>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'tail', from: 'c' } },
      { output: { id: '2', re: ['#<./loud>'], ty: ['*'], to: 'c' } },
      { input: { id: '3', op: 'field', from: 'c' } },
      { output: { id: '3', re: [{ l: '#<./loud>', n: 1 }], ty: [{ l: '*', n: 'Integer' }], to: 'c' } },
      { input: { id: '4', op: 'named', from: 'c' } },
      { output: { id: '4', re: [{ L: '#<./loud>' }], ty: [{ L: '*' }], to: 'c' } },
    );
  });
});
