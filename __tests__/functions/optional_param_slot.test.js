import { expectBehavior } from '../helpers.js';

// A function with a param it can do without (one with a default) serves a slot that gives none,
// or gives it: its type keeps the optional group, `([Integer]) -> (Integer)`
// (notes/optional-params-2026-12-04.md).
describe('a function with a param it can do without, in a function slot', () => {
  const script = `
    call0 = (f () -> (Integer)) -> { return f() }
    call1 = (f (Integer) -> (Integer)) -> { return f(5) }
    callNamed = (f () -> (Integer)) -> { return f() }
    h = (x Integer = 1) -> x
    hn = (by: Integer = 2) -> by
    @lambda = { return call0((x Integer = 1) -> x) }
    @ref = { return call0(&h) }
    @given = { return call1(&h) }
    @named = { return callNamed(&hn) }
    mk = () -> (x Integer) -> x + 1
    @bound = {
      f () -> (Integer) = (x Integer = 1) -> x
      return f()
    }
    @replied = {
      f (Integer) -> (Integer) = mk()
      return f(2)
    }
  `;

  it('a lambda, given none', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambda', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a reference, given none', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'ref', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a reference, given it', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'given', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('a named one, given none', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'named', fr: 'c' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a typed bind of the function type, called with none', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'bound', fr: 'c' } },
      { output: { id: '5', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it("a typed bind of a call's function, called", async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'replied', fr: 'c' } },
      { output: { id: '6', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});
