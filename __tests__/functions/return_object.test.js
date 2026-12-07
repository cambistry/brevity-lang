import { expectBehavior } from '../helpers.js';

// Returning a sole tuple-typed value returns it as the reply: its
// positional and named fields spread, exactly like `return ...r`. This makes
// `r (x: Integer) = f(); return r` a transparent forward of f's reply (a bind
// typed by a shape takes the whole reply). Explicit and implicit forms agree.

describe('returning a tuple forwards a reply', () => {
  const script = `
    g = (n Integer) -> { return x: n }
    f = (n Integer) -> { r (x: Integer) = g(n); return r }
    fi = (n Integer) -> { r (x: Integer) = g(n); r }

    @testReturn = { :x Integer = f(1); return result: x }

    @testImplicit = { :x Integer = fi(2); return result: x }

    @testLambda = {
      fl = () -> { r (x: Integer) = g(3); r }
      :x Integer = fl()
      return result: x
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
});

describe('returning a tuple built here spreads its fields', () => {
  const script = `
    fp = (r (Integer, Integer)) -> { r }
    @testParam = {
      p = (4, 5)
      t (Integer, Integer) = fp(p)
      return t
    }

    @testPositional = {
      r = (100, 200)
      return r
    }

    @testMixed = {
      r = (1, 2, x: "extra")
      return r
    }

    @testNotSole = {
      r = (100, 200)
      return r, 7
    }
  `;

  it('a tuple param returned whole', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testParam', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [4, 5], to: 'c' }) },
    );
  });
  it('positional tuple spreads its positionals', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testPositional', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [100, 200], to: 'c' }) },
    );
  });
  it('mixed tuple spreads both', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testMixed', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1, 2, { x: 'extra' }], to: 'c' }) },
    );
  });
  it('a tuple among several values stays one value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testNotSole', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [[100, 200], 7], to: 'c' }) },
    );
  });
});
