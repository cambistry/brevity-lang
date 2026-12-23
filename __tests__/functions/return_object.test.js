import { expectBehavior } from '../helpers.js';

// Returning a sole tuple value returns it as the reply: its positional and named fields
// spread, exactly like `return ...r`. A named reply taken apart and replied, `:x Integer = f();
// return :x`, reaches the caller under its name. Explicit and implicit forms agree.

describe('returning a tuple forwards a reply', () => {
  const script = `
    g = (n Integer) -> { return x: n }
    f = (n Integer) -> { :x Integer = g(n); return :x }
    fi = (n Integer) -> { :x Integer = g(n); :x }

    @testReturn = { :x Integer = f(1); return result: x }

    @testImplicit = { :x Integer = fi(2); return result: x }

    @testLambda = {
      fl = () -> { x: v Integer = g(3); x: v }
      :x Integer = fl()
      return result: x
    }
  `;

  it('return r — names reach the caller', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testReturn', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { result: 1 }, to: 'c' }) },
    );
  });
  it('implicit r — names reach the caller', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testImplicit', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { result: 2 }, to: 'c' }) },
    );
  });
  it('implicit r in a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testLambda', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: { result: 3 }, to: 'c' }) },
    );
  });
});

describe('returning a tuple built here spreads its fields', () => {
  const script = `
    @testPositional = {
      ...r = (100, 200)
      return r
    }

    @testMixed = {
      ...r = (1, 2, x: "extra")
      return r
    }

    @testNotSole = {
      ...r = (100, 200)
      return r, 7
    }
  `;

  it('positional tuple spreads its positionals', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testPositional', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [100, 200], to: 'c' }) },
    );
  });
  it('mixed tuple spreads both', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testMixed', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1, 2, { x: 'extra' }], to: 'c' }) },
    );
  });
  it('a tuple among several values stays one value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testNotSole', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [[100, 200], 7], to: 'c' }) },
    );
  });
});
