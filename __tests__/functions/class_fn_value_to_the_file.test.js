import { expectBehavior } from '../helpers.js';

// A class's function value given to one of the file's functions goes up as the file sees it: at its
// address from the file's root (`#<:~kk:lam!:@0>`). The file calls it there, and it runs in the
// instance, its writes the instance's. One an instance holds by a param, another's, goes on as it
// is.
describe("a class's function value given to the file's function", () => {
  const script = `
    run! = (f () => (Integer)) : Integer -> { return f() }
    look = (f () -> (Integer)) : Integer -> { return f() }
    K = () -> *{
      k *Integer = 0
      @lam! = () : Integer -> run!(() -> {
        k <- 7
        return 8
      })
      @read = () : Integer -> look(() -> k + 1)
      @local = () : Integer -> {
        g = () -> k + 2
        return look(&g)
      }
      h = () -> k + 20
      @cap = (n Integer) : Integer -> look(() -> k + n)
      @own = () : Integer -> look(&h)
      @nest = () : Integer -> j.go()
      J = () -> *{
        @go = () : Integer -> look(() -> 30)
      }
      j = J()
      @k = { return k }
    }
    kk = K()
    s = *{
      v *Integer = 0
      @go! = () : Integer -> run!(() -> {
        v <- 4
        return 40
      })
      @v = { return v }
    }
    B = () -> *{ @relay = (f () -> (Integer)) : Integer -> look(&f) }
    bb = B()
    A = () -> *{
      a *Integer = 3
      @viaB = () : Integer -> bb.relay(() -> a + 10)
    }
    aa = A()
    @viaB = { return aa.viaB() }
    @cap = { return kk.cap(5) }
    @own = { return kk.own() }
    @nest = { return kk.nest() }
    @single! = { return s.go!() }
    @sv = { return s.v() }
    @lamClass! = { return kk.lam!() }
    @readClass = { return kk.read() }
    @localClass = { return kk.local() }
    @kv = { return kk.k() }
  `;

  it('a writing lambda runs in the instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lamClass!', fr: 'c' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'kv', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'readClass', fr: 'c' } },
      { output: { id: '3', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'localClass', fr: 'c' } },
      { output: { id: '4', re: 9, ty: 'Integer', to: 'c' } });
  });

  it('one that captures, a private function, from a class in a class, from a singleton, and one relayed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cap', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'own', fr: 'c' } },
      { output: { id: '2', re: 20, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'nest', fr: 'c' } },
      { output: { id: '3', re: 30, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'single!', fr: 'c' } },
      { output: { id: '4', re: 40, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'sv', fr: 'c' } },
      { output: { id: '5', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'viaB', fr: 'c' } },
      { output: { id: '6', re: 13, ty: 'Integer', to: 'c' } });
  });
});
