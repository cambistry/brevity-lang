import { expectBehavior } from '../helpers.js';

// A name given to a local function's call is read again after it: the call takes its value,
// never the name itself.

describe('a name given to a local function, read again after', () => {
  const script = String.raw`
    @twice = (n Integer) -> {
      g = (k Integer) : Integer -> k + 1
      a Integer = g(n)
      b Integer = g(n - 1)
      return a + b
    }
    @after = (n Integer) -> {
      f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)
      return a + n
    }
    @recursiveTwice = (n Integer) -> {
      f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)
      b Integer = f(n - 1)
      return a + b
    }
  `;

  it('a local function called twice with it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { twice: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
    );
  });

  it('a recursive local function, and the name read after', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { after: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 28, ty: 'Integer', to: 'c' } },
    );
  });

  it('a recursive local function called twice with it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { recursiveTwice: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 30, ty: 'Integer', to: 'c' } },
    );
  });
});
