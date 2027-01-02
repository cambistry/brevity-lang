import { expectBehavior } from '../helpers.js';

// An overload chosen by its args' types, given an instance of one of the file's classes: the instance
// is tagged by its maker's address (`:~D`), as a param of the class expects it, so the clause of its
// class takes it. In a pipe beside a condition clause, and in a named overload. An instance of a
// class made from it (`E = D ^ …`) is one of the class's, and its clause takes it too.
describe('clauses taking an instance', () => {
  const script = `
    D = (n Integer) -> *{ @a = { return n } }
    E = D ^ *{ @b = { return 2 } }
    @piped = (k Integer) -> {
      d D = D(k)
      r Integer = d |> ((k > 5) -> 0
        (y D) -> y.a())
      return r
    }
    @typed = (k Integer) -> {
      d D = D(k)
      r Integer = d |> ((y D) -> y.a()
        (t Text) -> 0)
      return r
    }
    g = (y D) -> y.a()
    g << (n Integer) -> n
    @named = (k Integer) -> {
      d D = D(k)
      return g(d) + g(1)
    }
    @sub = (k Integer) -> {
      e = E(k)
      return g(e)
    }
  `;

  it('takes it by its class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { piped: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { piped: 9 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { typed: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { named: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 5, ty: 'Integer', to: 'c' } });
  });

  it('takes an instance of a subclass by its class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sub: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } });
  });
});
