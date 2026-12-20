import { expectBehavior } from '../helpers.js';

// A function value an instance was given, passed on to an actor it doesn't hold (`k`, held by an
// actor up the chain), goes as that actor sees it: the file's lambda is `#<..:relay:@0>` to `bx`
// and to `k` alike (notes/lambda-address-from-an-instance-2026-12-09.md).
describe('a function value from further up, relayed to an actor not held', () => {
  const script = `
    K = () -> *{
      @f = (f () -> (Integer)) -> { return f() }
      @byName = (by: () -> (Integer)) -> { return by() }
    }
    k = K()
    Bx = () -> *{
      In = () -> *{
        @relay = (f () -> (Integer)) -> { return k.f(f) }
      }
      i = In()
      @relay = (f () -> (Integer)) -> { return k.f(f) }
      @named = (f () -> (Integer)) -> { return k.byName(by: f) }
      @twoUp = (f () -> (Integer)) -> { return i.relay(f) }
      via = (c K, f () -> (Integer)) -> { return c.f(f) }
      @viaParam = (f () -> (Integer)) -> { return via(k, &f) }
    }
    bx = Bx()
    @relay = { return bx.relay(() -> 9) }
    @named = { return bx.named(() -> 10) }
    @twoUp = { return bx.twoUp(() -> 11) }
    @viaParam = { return bx.viaParam(() -> 13) }
    @local = {
      g = () -> 12
      return bx.relay(&g)
    }
  `;

  it('relayed once, by name, from two levels down, through a param, a local function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'relay', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'named', fr: 'c' } },
      { output: { id: '2', re: 10, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'twoUp', fr: 'c' } },
      { output: { id: '3', re: 11, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'viaParam', fr: 'c' } },
      { output: { id: '4', re: 13, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'local', fr: 'c' } },
      { output: { id: '5', re: 12, ty: 'Integer', to: 'c' } },
    );
  });
});
