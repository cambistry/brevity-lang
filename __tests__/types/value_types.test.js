import { expectBehavior } from '../helpers.js';

// A bind's value has its type, whatever kind it is (notes/every-name-is-typed-2026-12-08.md):
// an instance a function replies, a function, a value of anything. Every target reads it from
// there: a call on the instance reaches it, and a reply of the value is tagged with its type.
describe('a bind\'s value typed for every target', () => {
  const script = `
    Counter = *(n Integer) -> {
      @get = () -> value: n
    }
    mk = () -> Counter(10)
    either = (big Boolean) -> if (big) Counter(100) else Counter(1)
    deeper = (k Integer) -> if (k == 0) Counter(7) else deeper(k - 1)
    id = (x Anything) -> x

    @made = {
      c = mk()
      :value Integer = c.get()
      return :value
    }
    @branch = (big Boolean) -> {
      c = either(big)
      :value Integer = c.get()
      return :value
    }
    @recursive = (k Integer) -> {
      c = deeper(k)
      :value Integer = c.get()
      return :value
    }
    @inline = (big Boolean) -> {
      c = if (big) Counter(3) else either(false)
      :value Integer = c.get()
      return :value
    }
    fb = mk()
    @tailNamed = { mk().get() }
    @boundNamed = {
      c = mk()
      c.get()
    }
    @fileNamed = { fb.get() }
    @typed = {
      c Counter = mk()
      :value Integer = c.get()
      return :value
    }
    @direct = {
      :value Integer = mk().get()
      return :value
    }
    @function = (n Integer) -> {
      f = (x Integer) -> x + 1
      g = &f
      r Integer = g(n)
      return r
    }
    @anything = (n Integer) -> {
      r = id(n)
      return :r
    }
  `;

  it('an instance a function replies', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'made', from: 'c' } },
      { output: { id: '1', re: [{ value: 10 }], ty: [{ value: 'Integer' }], to: 'c' } },
    );
  });

  it('an instance a function replies from an `if`', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[false], 'branch'], ty: [['Boolean']], from: 'c' } },
      { output: { id: '2', re: [{ value: 1 }], ty: [{ value: 'Integer' }], to: 'c' } },
    );
  });

  it('an instance a function that calls itself replies', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[2], 'recursive'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [{ value: 7 }], ty: [{ value: 'Integer' }], to: 'c' } },
    );
  });

  it('an instance an `if` gives, one branch a construction', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[false], 'inline'], ty: [['Boolean']], from: 'c' } },
      { output: { id: '4', re: [{ value: 1 }], ty: [{ value: 'Integer' }], to: 'c' } },
    );
  });

  it('a call on an instance a function replies, held in the body or at file level, as the function\'s value, replying a named value', async () => {
    await expectBehavior(script,
      { input: { id: '11', op: 'tailNamed', from: 'c' } },
      { output: { id: '11', re: [{ value: 10 }], ty: [{ value: 'Integer' }], to: 'c' } },
      { input: { id: '12', op: 'boundNamed', from: 'c' } },
      { output: { id: '12', re: [{ value: 10 }], ty: [{ value: 'Integer' }], to: 'c' } },
      { input: { id: '13', op: 'fileNamed', from: 'c' } },
      { output: { id: '13', re: [{ value: 10 }], ty: [{ value: 'Integer' }], to: 'c' } },
    );
  });

  it('an instance a function replies, bound with its class written', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'typed', from: 'c' } },
      { output: { id: '7', re: [{ value: 10 }], ty: [{ value: 'Integer' }], to: 'c' } },
    );
  });

  it('an instance a function replies, called with no bind', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'direct', from: 'c' } },
      { output: { id: '8', re: [{ value: 10 }], ty: [{ value: 'Integer' }], to: 'c' } },
    );
  });

  it('a function, called through its name', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: [[4], 'function'], ty: [['Integer']], from: 'c' } },
      { output: { id: '5', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a value of anything, tagged with its own type', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: [[4], 'anything'], ty: [['Integer']], from: 'c' } },
      { output: { id: '6', re: [{ r: 4 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });
});

// An instance a function replied, called as a function's value: its reply's one value, once.
describe('a call on an instance a function replied, as a function\'s value', () => {
  const script = `
    @Pub = *{
      @one = { 2 }
    }
    @Holder = *{
      mk = () -> @Pub()
      @held = {
        p = mk()
        p.one()
      }
    }
  `;

  it('replies the call\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[], '$new'], to: ':Holder', from: 'c' } },
      { output: { id: '1', re: ['#<:Holder:1>'], ty: [':Holder'], to: 'c', from: ':Holder' } },
      { input: { id: '2', op: 'held', to: ':Holder:1', from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c', from: ':Holder:1' } },
    );
  });
});
