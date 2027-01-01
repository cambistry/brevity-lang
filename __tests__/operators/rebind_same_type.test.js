import { expectBehavior } from '../helpers.js';

// A rebind of the same type stands, every kind; an overload's clauses added before any reference.
describe('a rebind of the same type, and clauses added before a reference', () => {
  const script = `
    term P(Integer)
    A = () -> *{ @a = { return 1 } }
    B = A ^ () -> *{ @a = { return 2 } }
    ys = [1]
    ys = [2, 3]
    k = () -> 5
    k << (n Integer) -> n * 10
    @term = {
      p = P(1)
      p = P(2)
      return p
    }
    @list = {
      xs = [1]
      xs = [4, 5]
      return xs
    }
    @actor = {
      x = A()
      x = B()
      return x.a()
    }
    @file = { return ys }
    @clauses = {
      g = () -> 1
      g << (n Integer) -> n + 1
      return g() + g(5) + k() + k(2)
    }
  `;

  it('a term, a List, an actor by a subclass, at file level', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'term', fr: 'c' } },
      { output: { id: '1', re: 2, ty: ':P', to: 'c' } },
      { input: { id: '2', op: 'list', fr: 'c' } },
      { output: { id: '2', re: [4, 5], ty: ['=t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'actor', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'file', fr: 'c' } },
      { output: { id: '4', re: [2, 3], ty: ['=t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it("an overload's clauses, added before any reference", async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'clauses', fr: 'c' } },
      { output: { id: '5', re: 32, ty: 'Integer', to: 'c' } },
    );
  });
});
