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
