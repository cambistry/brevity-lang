import { expectBehavior } from '../helpers.js';

// A tuple in a call's arg goes out in the wire's form, its entries, tagged by its shape
// (notes/object-model-2026-12-02.md): the receiver unpacks it by the tag.
describe('a tuple in an arg', () => {
  const script = `
    use Sink = "Sink" as { take (o: (Integer, Integer, k: Integer)) -> (), put ((Integer, k: Text)) -> () }
    @named = {
      o = (1, 2, k: 3)
      Sink.take(o: o)
      return 1
    }
    @positional = {
      o = (1, k: "a")
      Sink.put(o)
      return 1
    }
    @took = (o: (Integer, Integer, k: Integer)) -> {
      x Integer, y Integer, k: k Integer = o
      return x + y + k
    }
    @at = (o (Integer, k: Text), n Integer) -> {
      x Integer, k: k Text = o
      return "#{k}#{x + n}"
    }
  `;

  it('goes out as its entries, tagged by its shape', async () => {
    await expectBehavior(script,
      { input: { id: 'n', op: 'named', from: 'c' } },
      { output: { id: '1', op: [[{ o: [1, 2, { k: 3 }] }], 'take'], ty: [[{ o: ['Integer', 'Integer', { k: 'Integer' }] }]], to: 'Sink', from: ':named' } },
      { input: { id: '1', re: [], ty: [], from: 'Sink' } },
      { output: { id: 'n', re: [1], ty: ['Integer'], to: 'c' } },
      { input: { id: 'p', op: 'positional', from: 'c' } },
      { output: { id: '2', op: [[[1, { k: 'a' }]], 'put'], ty: [[['Integer', { k: 'Text' }]]], to: 'Sink', from: ':positional' } },
    );
  });

  it('comes in so', async () => {
    await expectBehavior(script,
      { input: { id: 't', op: [[{ o: [1, 2, { k: 3 }] }], 'took'], ty: [[{ o: ['Integer', 'Integer', { k: 'Integer' }] }]], from: 'c' } },
      { output: { id: 't', re: [6], ty: ['Integer'], to: 'c' } },
      { input: { id: 'a', op: [[[1, { k: 'a' }], 2], 'at'], ty: [[['Integer', { k: 'Text' }], 'Integer']], from: 'c' } },
      { output: { id: 'a', re: ['a3'], ty: ['Text'], to: 'c' } },
    );
  });
});
