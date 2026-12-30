import { expectBehavior } from '../helpers.js';

// A param holding a function value, passed on by `&` or called: the value it holds, whatever its
// name spells (an own function `f`), and bound and called by one name with a `!` or a `.`.
describe('a function param, passed on and called', () => {
  const script = `
    a *Integer = 0
    one = (x Integer) -> x + 1
    run1 = (f (Integer) -> (Integer), a Integer) -> f(a)
    twice = (f (Integer) -> (Integer), a Integer) -> {
      x Integer = run1(&f, a)
      y Integer = run1(&f, x)
      return y
    }
    f = (x Integer) -> x * 100
    C = () -> *{
      @go = (n Integer) -> twice((x Integer) -> x * 2, n)
    }
    @t = { x Integer = twice(&one, 1); return x }
    @lam = { x Integer = twice((k Integer) -> k + 5, 1); return x }
    @inClass = { c = C(); return c.go(3) }
    @a = () -> a
    twice! = (f! () => ()) -> {
      f!()
      f!()
    }
    kick! = (g. () => .) -> { g()... }
    @go! = () -> { twice!(() -> { a <- a + 1 }) }
    @quiet! = () -> { kick!(() -> { a <- a + 10 }) }
  `;

  it('passes the value it holds, and is called by the name it is bound by', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 't', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'lam', fr: 'c' } },
      { output: { id: '2', re: 11, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'inClass', fr: 'c' } },
      { output: { id: '3', re: 12, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'go!', fr: 'c' } },
      { output: { id: '4', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '5', op: 'a', fr: 'c' } },
      { output: { id: '5', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'quiet!', fr: 'c' } },
      { output: { id: '6', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '7', op: 'a', fr: 'c' } },
      { output: { id: '7', re: 12, ty: 'Integer', to: 'c' } });
  });
});
