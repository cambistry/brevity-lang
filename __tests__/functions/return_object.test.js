import { expectBehavior } from '../helpers.js';

// Returning a sole Object-typed value returns it as the reply: its
// positional and named fields spread, exactly like `return ...r`. This makes
// `r Object = f(); return r` a transparent forward of f's reply (a typed
// Object bind takes the whole reply). Explicit and implicit forms agree.

describe('returning an Object spreads its fields', () => {
  const script = `
    g = (n Integer) -> { return x: n }
    f = (n Integer) -> { r Object = g(n); return r }
    fi = (n Integer) -> { r Object = g(n); r }

    @testReturn = { :x Integer = f(1); return result: x }

    @testImplicit = { :x Integer = fi(2); return result: x }

    @testLambda = {
      fl = () -> { r Object = g(3); r }
      :x Integer = fl()
      return result: x
    }

    fp = (r Object) -> { r }
    @testParam = {
      t Object = fp(Object(4, 5))
      return t
    }

    @testPositional = {
      r Object = Object(100, 200)
      return r
    }

    @testMixed = {
      r Object = Object(1, 2, x: "extra")
      return r
    }

    @testNotSole = {
      r Object = Object(100)
      return r, 7
    }
  `;

  it('return r — names reach the caller', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testReturn', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ result: 1 }], to: 'c' }) },
    );
  });
  it('implicit r — names reach the caller', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testImplicit', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ result: 2 }], to: 'c' }) },
    );
  });
  it('implicit r in a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testLambda', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ result: 3 }], to: 'c' }) },
    );
  });
  it('an Object param returned whole', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testParam', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [4, 5], to: 'c' }) },
    );
  });
  it('positional Object spreads its positionals', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testPositional', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [100, 200], to: 'c' }) },
    );
  });
  it('mixed Object spreads both', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testMixed', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1, 2, { x: 'extra' }], to: 'c' }) },
    );
  });
  it('an Object among several values stays one value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testNotSole', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [[100], 7], to: 'c' }) },
    );
  });
});
