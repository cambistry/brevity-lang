import { createActor, expectBehavior } from '../helpers.js';

// A `ty` reduces `[T]` to `T` at every level (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md):
// a List tag's element, a tuple's entry and a named slot's are each a value's own tag. One in
// brackets below the top makes the message malformed, refused as one at the top is, and the actor
// goes on.
describe('an unreduced [T] inside a request\'s ty', () => {
  const script = `
    @count = (xs List[Integer]) -> List.size(xs)
    @two = (a Integer, xs List[Integer]) -> a + List.size(xs)
    @named = (xs: List[Integer]) -> List.size(xs)
  `;

  it("in a List tag's element: refused, as at the top", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { count: 7 }, ty: ['%t', 'List', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { count: 7 }, ty: ['%t', 'List', ['Integer']], fr: 'c' } },
      { output: { id: '2', ex: { count: 'bad_op' }, to: 'c' } },
      { input: { id: '3', op: { count: 7 }, ty: ['Integer'], fr: 'c' } },
      { output: { id: '3', ex: { count: 'bad_op' }, to: 'c' } },
      { input: { id: '4', op: { count: [7, 8] }, ty: ['%t', 'List', ['Integer', 'Integer']], fr: 'c' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it("in a tuple's entry and a named slot's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { two: [1, [7, 8]] }, ty: ['Integer', ['%t', 'List', ['Integer', 'Integer']]], fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { two: [1, 7] }, ty: ['Integer', ['%t', 'List', ['Integer']]], fr: 'c' } },
      { output: { id: '2', ex: { two: 'bad_op' }, to: 'c' } },
      { input: { id: '3', op: { named: { xs: 7 } }, ty: { xs: ['%t', 'List', 'Integer'] }, fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { named: { xs: 7 } }, ty: { xs: ['%t', 'List', ['Integer']] }, fr: 'c' } },
      { output: { id: '4', ex: { named: 'bad_op' }, to: 'c' } },
    );
  });
});

// A reply is malformed alike: the call waiting on it fails.
describe('an unreduced [T] inside a reply\'s ty', () => {
  const script = `
    use Svc = "svc.bv" as { xs () -> (List[Integer]), pair () -> (Integer, List[Integer]) }
    @g = {
      xs List[Integer] = Svc.xs()
      return List.size(xs)
    }
    @h = {
      a, xs = Svc.pair()
      return a + List.size(xs)
    }
  `;

  it('fails the call waiting on it, and the next is answered', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'g', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'xs' }) },
        { input: { id: '1', re: 7, ty: ['%t', 'List', ['Integer']] } },
        { output: { id: 'a', ex: { g: 'error' }, to: 'c' } },
        { input: { id: 'b', op: 'h', fr: 'c' } },
        { output: expect.objectContaining({ id: '2', op: 'pair' }) },
        { input: { id: '2', re: [1, 7], ty: ['Integer', ['%t', 'List', ['Integer']]] } },
        { output: { id: 'b', ex: { h: 'error' }, to: 'c' } },
        { input: { id: 'c', op: 'g', fr: 'c' } },
        { output: expect.objectContaining({ id: '3', op: 'xs' }) },
        { input: { id: '3', re: 7, ty: ['%t', 'List', 'Integer'] } },
        { output: { id: 'c', re: 1, ty: 'Integer', to: 'c' } },
      ],
    });
  });
});
