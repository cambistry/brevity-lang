import { expectBehavior } from '../helpers.js';

// A lambda a class gives to a function of the file it's declared in goes as its address: the
// file's function calls it back in the class, where it reads the class's names. A local function
// of the class, by reference, the same.
describe('a class\'s lambda given to its file\'s function', () => {
  const script = `
    called = (p (Integer) -> (Boolean), k Integer) -> p(k + 1)
    keep = (p (Integer) -> (Boolean), k Integer) -> List.filter([k, k + 1], &p)
    namedP = (k Integer, p: (Integer) -> (Boolean)) -> p(k + 1)
    C = (n Integer) -> *{
      @noCap = { called((x Integer) -> x > 2, n) }
      @cap = { called((x Integer) -> x > n, n) }
      @kept = { keep((x Integer) -> x > n, n) }
      @named = { namedP(n, p: (x Integer) -> x > n) }
      @byRef = {
        g = (x Integer) -> x > n
        return called(&g, n), namedP(n, p: &g)
      }
    }
    @run = (n Integer) -> {
      c = C(n)
      return c.noCap(), c.cap(), c.kept(), c.named()
    }
    @byRef = (n Integer) -> {
      c = C(n)
      return ...c.byRef()
    }
  `;

  it('called back there, with and without a capture, passed on to a List function, and named', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { run: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [true, true, 4, true], ty: ['Boolean', 'Boolean', ['%t', 'List', 'Integer'], 'Boolean'], to: 'c' } },
    );
  });

  it('a local function of the class, by reference, positional and named', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { byRef: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [true, true], ty: ['Boolean', 'Boolean'], to: 'c' } },
    );
  });
});

// Called back from the file's function, the lambda may call the file's function in turn: the
// file's actor answers it while it waits on the lambda. One replying several values forwards them
// by '...', the file's own call, the class's or an instance's.
describe('a class\'s lambda called back by its file\'s function, calling back out', () => {
  const script = `
    one = (x Integer) -> x + 1
    st = (x Integer) -> { return x, k: x }
    run1 = (f (Integer) -> (Integer), a Integer) -> f(a)
    run = (f (Integer) -> (Integer, k: Integer), a Integer) -> { return ...f(a) }
    Pair = () -> *{ @p = (a Integer) -> { return a, k: a } }
    K = () -> *{
      pk = (x Integer) -> { return x, k: x }
      @callsOut = {
        x Integer = run1((b Integer) -> one(b), 3)
        return x
      }
      @inline = { return ...run((b Integer) -> ...st(b), 3) }
      @bound = {
        l = (b Integer) -> { return ...st(b) }
        return ...run(&l, 3)
      }
      @guarded = {
        l = (b Integer) -> {
          if (b == 0) { return 0, k: 0 }
          return ...st(b)
        }
        return ...run(&l, 3)
      }
      @own = { return ...run((b Integer) -> ...pk(b), 3) }
      @instance = {
        c = Pair()
        l = (b Integer) -> { ...c.p(b) }
        return ...run(&l, 3)
      }
    }
    @callsOut = { k = K(); x Integer = k.callsOut(); return x }
    @inline = { k = K(); return ...k.inline() }
    @bound = { k = K(); return ...k.bound() }
    @guarded = { k = K(); return ...k.guarded() }
    @own = { k = K(); return ...k.own() }
    @instance = { k = K(); return ...k.instance() }
  `;

  it('one value from the file\'s function; several forwarded, inline, bound, past a guard; the class\'s own call and an instance\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callsOut', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inline', fr: 'c' } },
      { output: { id: '2', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '3', op: 'bound', fr: 'c' } },
      { output: { id: '3', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '4', op: 'guarded', fr: 'c' } },
      { output: { id: '4', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '5', op: 'own', fr: 'c' } },
      { output: { id: '5', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '6', op: 'instance', fr: 'c' } },
      { output: { id: '6', re: [3, { k: 3 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
    );
  });
});
