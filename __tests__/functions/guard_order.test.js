import { expectBehavior } from '../helpers.js';

// What follows a guard (`if c { return … }`) runs only past it, whatever it is: a reply taken
// apart, an actor made, a function bound. A writer called there doesn't write when the guard
// returns, and one in the guard's own branch writes. In a handler, a function, a class's function
// and a lambda; past two guards in turn.
describe('the statements after a guard', () => {
  const script = `
    count *Integer = 0
    one! = () -> {
      count <- count + 1
      return 1
    }
    two! = () -> {
      count <- count + 1
      return 1, 2
    }
    bump! = () -> { count <- count + 1 }
    Box = (n Integer) -> *{ @get = { return n } }
    priv! = (k Integer) -> {
      if k <= 1 { return 0 }
      a, b = two!()
      return a + b
    }
    K = () -> *{
      @m! = (k Integer) -> {
        if k <= 1 { return 0 }
        a, b = two!()
        return a + b
      }
    }
    kk = K()
    @destructures! = (k Integer) -> {
      if k <= 1 { return 0 }
      a, b = two!()
      return a + b
    }
    @makes! = (k Integer) -> {
      if k <= 1 { return 0 }
      b = Box(one!())
      return b.get()
    }
    @bindsFn! = (k Integer) -> {
      if k <= 1 { return 0 }
      a = one!()
      g = (x Integer) -> x + a
      return g(1)
    }
    @twoGuards! = (k Integer) -> {
      if k <= 1 { return 0 }
      a, b = two!()
      if k <= 2 { return a }
      bump!()
      return b
    }
    @private! = (k Integer) -> { return priv!(k) }
    @inClass! = (k Integer) -> { return kk.m!(k) }
    @inLambda! = (k Integer) -> {
      f! = (j Integer) -> {
        if j <= 1 { return 0 }
        a, b = two!()
        return a + b + j
      }
      return f!(k)
    }
    @inLambdaGuardWrites! = (k Integer) -> {
      f! = (j Integer) -> {
        if j <= 1 {
          bump!()
          return 0
        }
        return j
      }
      return f!(k)
    }
    kept *Text = ""
    @keep! = (body Text, k Integer) -> {
      if k <= 0 { return "none" }
      held Text = body
      kept <- held
      again Text = body
      return again
    }
    @count = { return count }
  `;

  it('a reply taken apart, an actor made and a function bound, each past the guard or not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'destructures!': 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'makes!': 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { 'bindsFn!': 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'count', fr: 'c' } },
      { output: { id: '4', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { 'destructures!': 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: { 'makes!': 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: { 'bindsFn!': 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '8', op: 'count', fr: 'c' } },
      { output: { id: '8', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('past two guards in turn', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'twoGuards!': 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'count', fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { 'twoGuards!': 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'count', fr: 'c' } },
      { output: { id: '4', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { 'twoGuards!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'count', fr: 'c' } },
      { output: { id: '6', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('in a function, a class\'s function and a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'private!': 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'inClass!': 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { 'inLambda!': 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'count', fr: 'c' } },
      { output: { id: '4', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { 'inLambda!': 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'count', fr: 'c' } },
      { output: { id: '6', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a name bound to another past the guard, the other read again', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'keep!': ['x', 1] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
    );
  });

  it("a write in a guard's own branch, in a lambda, before its reply", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'inLambdaGuardWrites!': 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'count', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });
});
