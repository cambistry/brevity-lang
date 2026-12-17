import { expectBehavior } from '../helpers.js';

// A term's value in a call's arg goes out in the wire's form, its fields, tagged by its type
// (notes/object-model-2026-12-02.md): the receiver unpacks it by the tag. A name holding a tuple
// is typed by a term, never by a shape (notes/a-tuple-shape-types-only-a-function-2026-12-16.md).
describe('a term\'s value in an arg', () => {
  const script = `
    term Trio(Integer, Integer, k: Integer)
    term Tagged(Integer, k: Text)
    use Sink = "Sink" as { take (o: Trio) -> (), put (Tagged) -> () }
    @named = {
      o = Trio(1, 2, k: 3)
      Sink.take(o: o)
      return 1
    }
    @positional = {
      o = Tagged(1, k: "a")
      Sink.put(o)
      return 1
    }
    @took = (o: Trio) -> {
      x Integer, y Integer, k: k Integer = ...o
      return x + y + k
    }
    @at = (o Tagged, n Integer) -> {
      x Integer, k: k Text = ...o
      return "#{k}#{x + n}"
    }
  `;

  it('goes out as its fields, tagged by its type', async () => {
    await expectBehavior(script,
      { input: { id: 'n', op: 'named', fr: 'c' } },
      { output: { id: '1', op: [[{ o: [1, 2, { k: 3 }] }], 'take'], ty: { o: ':Trio' }, to: 'Sink', fr: ':named' } },
      { input: { id: '1', re: [], ty: [], fr: 'Sink' } },
      { output: { id: 'n', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: 'p', op: 'positional', fr: 'c' } },
      { output: { id: '2', op: [[[1, { k: 'a' }]], 'put'], ty: ':Tagged', to: 'Sink', fr: ':positional' } },
    );
  });

  it('comes in so', async () => {
    await expectBehavior(script,
      { input: { id: 't', op: [[{ o: [1, 2, { k: 3 }] }], 'took'], ty: { o: ':Trio' }, fr: 'c' } },
      { output: { id: 't', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: 'a', op: [[[1, { k: 'a' }], 2], 'at'], ty: [':Tagged', 'Integer'], fr: 'c' } },
      { output: { id: 'a', re: 'a3', ty: 'Text', to: 'c' } },
    );
  });
});
