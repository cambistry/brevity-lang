import { expectBehavior, compileSource } from '../helpers.js';

describe('assignment', () => {
  let script = `
    @typedAssign = () -->
      result Integer = if true {
        x Integer = 42
      } else {
        0
      }
      return :result
    end @typedAssign

    @untypedAssign = () -->
      result Integer = if true {
        x Integer
        x = 42 as Integer
      } else {
        0
      }
      return :result
    end @untypedAssign

    @plainLocal = () -->
      x = 40
      result Integer = x + 2
      return :result
    end @plainLocal

    Counter = (n Integer) -> *{
      @get = () -> { return n }
    }
    @rebind = {
      c = Counter(3)
      v1 = c.get()
      c = Counter(4)
      return v1 + c.get()
    }
    @rebindTyped = {
      c Counter = Counter(3)
      c = Counter(4)
      return c.get()
    }
    Sub = Counter ^ (n Integer, k Integer) -> *{
      super(n)
      @k = () -> { return k }
    }
    @rebindSub = {
      c Counter = Counter(3)
      c = Sub(4, 5)
      return c.get()
    }
    @rebindSubUntyped = {
      c = Counter(3)
      c = Sub(6, 5)
      return c.get()
    }
    pair = () -> { return 3, 4 }
    @rebindDestructured = {
      b, c = 1, 2
      b, e = pair()
      return b + c + e
    }
    `;

  it('plain local var used in expression before reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'plainLocal', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it('typed assign as last block statement evaluates to assigned value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedAssign', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it("a name bound to an actor, bound again to another of its class, untyped and typed", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'rebind', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'rebindTyped', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it("a name bound to an actor, bound again to an instance of a subclass of its class, typed and untyped", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'rebindSub', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'rebindSubUntyped', fr: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('untyped assign as last block statement evaluates to assigned value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'untypedAssign', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it('a destructure rebinds a name to its slot of a reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'rebindDestructured', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
    );
  });
});

// A name's first bind gives it its type, written or taken from its value, and a rebind keeps
// it: the rebind's value is checked as a typed bind's is (a param's type is its name's too).
describe('a rebind keeps the name\'s type — compile errors', () => {
  it('a value of the same type, a literal of the form the type asks for, a tuple of the same shape: fine', () => {
    expect(() => compileSource(`
      g = () -> { return 3, 4 }
      h = () : Text -> "x"
      @f = {
        a = 1
        a = a + 1
        d Decimal = 1.5
        d = 2
        ...o = (1, n: 2)
        ...o = (3, n: 4)
        b, c = 1, 2
        b, e = g()
        t = h()
        t = "y"
        return a + b + c + e
      }
    `)).not.toThrow();
  });
});
