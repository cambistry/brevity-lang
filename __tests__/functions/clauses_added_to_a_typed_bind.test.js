import { expectBehavior } from '../helpers.js';

// A name declared a function type in a body, then added to (`f << …`): its clauses are one overload,
// tried in order, each taking what the type takes and giving what it gives, as an untyped name's are.
describe('clauses added to a typed function bind', () => {
  const script = `
    @fit = (k Integer) -> {
      f (Integer) -> (Integer) = (0 -> 100)
      f << (n Integer) -> n + 1
      return f(k)
    }
    @fitEmpty = (k Integer) -> {
      f (Integer) -> (Integer) = ()
      f << (n Integer) -> n + 1
      return f(k)
    }
    @group = (k Integer) -> {
      f (Integer) -> (Integer) = ()
      f << (0 -> 100)
      f << (n Integer) -> n + 1
      return f(k)
    }
    @reads = (k Integer) -> {
      f (Integer) -> (Integer) = (0 -> k)
      f << (n Integer) -> n + k
      return f(0) + f(1)
    }
    @defaulted = {
      f (Integer) -> (Integer) = (0 -> 50)
      f << (n Integer, m Integer = 2) -> n * m
      return f(0) + f(4)
    }
  `;

  it("answers by the bound clause where it matches", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fit: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 100, ty: 'Integer', to: 'c' } });
  });

  it('answers by the added clause where the bound one doesn’t match', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fit: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } });
  });

  it('answers by a clause added to a typed empty overload', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fitEmpty: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } });
  });

  it('answers by a group added to a typed empty overload', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { group: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 100, ty: 'Integer', to: 'c' } });
  });

  it('answers by the clause added after the group where it doesn’t match', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { group: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } });
  });

  it('reads the names of its function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { reads: 10 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 21, ty: 'Integer', to: 'c' } });
  });

  it('gives an added clause’s default where the call leaves it out', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'defaulted', fr: 'c' } },
      { output: { id: '1', re: 58, ty: 'Integer', to: 'c' } });
  });
});
