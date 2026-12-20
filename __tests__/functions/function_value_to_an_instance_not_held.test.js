import { expectBehavior } from '../helpers.js';

// A function value of an instance, given to an actor the instance doesn't hold (`k`, the
// file's), goes at the instance's root path (`#<:~Bx:1:passLambda:g>`), so a call through it
// reaches the instance (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
describe('a class\'s function value given to an instance it doesn\'t hold', () => {
  const script = `
    K = () -> *{
      @f = (f () -> (Integer)) -> { return f() }
      @withArg = (f (Integer) -> (Integer)) -> { return f(2) }
      @byName = (by: () -> (Integer)) -> { return by() }
      @bound = (f () -> (Integer)) -> {
        v = f()
        return v
      }
    }
    k = K()
    S = *{
      @lam = { return k.f(() -> 41) }
    }
    Bx = (n Integer) -> *{
      m = K()
      own = () : Integer -> { return 15 }
      @pass = { return k.f(&own) }
      @passLambda = {
        g = () -> 15
        return k.f(&g)
      }
      @inline = { return k.f(() -> n) }
      @captures = { return k.withArg((x Integer) -> x + n) }
      @bound = { return k.bound(() -> n * 2) }
      @named = { return k.byName(by: () -> n + 1) }
      @guard = {
        if n > 0 { return k.f(() -> n + 4) }
        return 0
      }
      via = (c K) -> { return c.f(() -> n + 3) }
      @viaParam = { return via(k) }
      @typed = {
        v Integer = k.f(() -> n + 5)
        return v
      }
      @ownChild = { return m.f(() -> n + 2) }
    }
    bx = Bx(3)
    @fromClass = { return bx.pass() }
    @fromClassLambda = { return bx.passLambda() }
    @inline = { return bx.inline() }
    @captures = { return bx.captures() }
    @bound = { return bx.bound() }
    @named = { return bx.named() }
    @guard = { return bx.guard() }
    @viaParam = { return bx.viaParam() }
    @typed = { return bx.typed() }
    @ownChild = { return bx.ownChild() }
    @single = { return S.lam() }
  `;

  it('an instance\'s own private function, its local one, a lambda, one capturing, one bound', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fromClass', fr: 'c' } },
      { output: { id: '1', re: 15, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'fromClassLambda', fr: 'c' } },
      { output: { id: '2', re: 15, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'inline', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'captures', fr: 'c' } },
      { output: { id: '4', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'bound', fr: 'c' } },
      { output: { id: '5', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('given by name, from a guard, through a param, into a typed bind; to its own instance; from a singleton', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'guard', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'viaParam', fr: 'c' } },
      { output: { id: '3', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'typed', fr: 'c' } },
      { output: { id: '4', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'ownChild', fr: 'c' } },
      { output: { id: '5', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'single', fr: 'c' } },
      { output: { id: '6', re: 41, ty: 'Integer', to: 'c' } },
    );
  });
});
