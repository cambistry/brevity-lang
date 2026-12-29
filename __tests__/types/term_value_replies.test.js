import { expectBehavior } from '../helpers.js';

// A term's value replied goes out in its wire form, however the function's value is written:
// the last line, a name bound to it, a `return`, an `if`'s branch, a class's function.
describe('a term value as a function\'s value', () => {
  const script = `
    term Q(Integer, n: Integer)
    Maker = () -> *{
      @make = { Q(2, n: 3) }
      @echo = (x Q) -> { return x }
      @anyMake = {
        a Anything = Q(2, n: 3)
        a
      }
    }
    m = Maker()
    @tail = { Q(0, n: 1) }
    @bound = {
      q = Q(0, n: 1)
      q
    }
    @ret = { return Q(0, n: 1) }
    @branched = (b Boolean) -> { if (b) Q(1, n: 1) else Q(0, n: 0) }
    @inClass = { m.make() }
    @listed = { [Q(0, n: 1)] }
    @guardedInClass = (b Boolean) -> {
      if b { return m.make() }
      Q(0, n: 0)
    }
    f = () -> { Q(0, n: 1) }
    fl = () -> { [Q(0, n: 1)] }
    @ownTail = { f() }
    @ownListTail = { fl() }
    @localTail = {
      h = () -> { Q(0, n: 1) }
      h()
    }
    @localPlainTail = {
      g = () -> Q(0, n: 1)
      g()
    }
    @echoed = { return m.echo(f()) }
    @viaEchoed = { return @echoed() }
    @anyTail = {
      a Anything = Q(0, n: 1)
      a
    }
    @anyRet = {
      a Anything = Q(0, n: 1)
      return a
    }
    @anyInClass = { m.anyMake() }
    @anyLocal = {
      h = () -> {
        a Anything = Q(0, n: 1)
        a
      }
      h()
    }
    @anyPastGuard = (k Integer) -> {
      if k <= 1 { return Q(0, n: 0) }
      a Anything = Q(k, n: 1)
      a
    }
    @unionTail = {
      a Q | Integer = Q(5, n: 1)
      a
    }
  `;

  // A reply of a named term value, forwarded from a call: the instance's and an own function's,
  // from a guard, as the last line and by \`return\`.
  const named = `
    term Q(Integer, n: Integer)
    Maker = () -> *{
      @make = () -> q: Q(2, n: 3)
      mq = () -> q: Q(2, n: 3)
      @guard = (b Boolean) -> {
        if b { return ...mq() }
        return q: Q(0, n: 0)
      }
    }
    m = Maker()
    @viaGuard = (b Boolean) -> { ...m.guard(b) }
    mk = () -> q: Q(2, n: 3)
    @guarded = (b Boolean) -> {
      if b { return ...m.make() }
      return q: Q(0, n: 0)
    }
    @guardedOwn = (b Boolean) -> {
      if b { return ...mk() }
      return q: Q(0, n: 0)
    }
    @tail = { ...m.make() }
    @ret = { return ...m.make() }
    @ownTail = { ...mk() }
    @ownRet = { return ...mk() }
  `;

  it('the last line, a bound name, a return', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tail', fr: 'c' } },
      { output: { id: '1', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
      { input: { id: '2', op: 'bound', fr: 'c' } },
      { output: { id: '2', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
      { input: { id: '3', op: 'ret', fr: 'c' } },
      { output: { id: '3', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
    );
  });

  it('an if\'s branch, a class\'s function, a List of them, a class\'s from a guard, an own call\'s, a handler\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { branched: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: [1, { n: 1 }], ty: ':Q', to: 'c' } },
      { input: { id: '2', op: 'inClass', fr: 'c' } },
      { output: { id: '2', re: [2, { n: 3 }], ty: ':Q', to: 'c' } },
      { input: { id: '3', op: 'listed', fr: 'c' } },
      { output: { id: '3', re: [0, { n: 1 }], ty: ['%t', 'List', ':Q'], to: 'c' } },
      { input: { id: '4', op: { guardedInClass: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '4', re: [2, { n: 3 }], ty: ':Q', to: 'c' } },
      { input: { id: '5', op: 'ownTail', fr: 'c' } },
      { output: { id: '5', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
      { input: { id: '6', op: 'ownListTail', fr: 'c' } },
      { output: { id: '6', re: [0, { n: 1 }], ty: ['%t', 'List', ':Q'], to: 'c' } },
      { input: { id: '7', op: 'viaEchoed', fr: 'c' } },
      { output: { id: '7', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
    );
  });

  it('a handler\'s lambda local\'s, braced and not, as the handler\'s last line', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'localTail', fr: 'c' } },
      { output: { id: '1', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
      { input: { id: '2', op: 'localPlainTail', fr: 'c' } },
      { output: { id: '2', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
    );
  });

  it('one held as Anything: the last line, a return, a class\'s function\'s last line, a lambda\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'anyTail', fr: 'c' } },
      { output: { id: '1', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
      { input: { id: '2', op: 'anyRet', fr: 'c' } },
      { output: { id: '2', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
      { input: { id: '3', op: 'anyInClass', fr: 'c' } },
      { output: { id: '3', re: [2, { n: 3 }], ty: ':Q', to: 'c' } },
      { input: { id: '4', op: 'anyLocal', fr: 'c' } },
      { output: { id: '4', re: [0, { n: 1 }], ty: ':Q', to: 'c' } },
    );
  });

  it('one held as Anything past a guard, the guard taken or not; one held as a union, the last line', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { anyPastGuard: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [0, { n: 0 }], ty: ':Q', to: 'c' } },
      { input: { id: '2', op: { anyPastGuard: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [3, { n: 1 }], ty: ':Q', to: 'c' } },
      { input: { id: '3', op: 'unionTail', fr: 'c' } },
      { output: { id: '3', re: [5, { n: 1 }], ty: ':Q', to: 'c' } },
    );
  });

  it('a named one forwarded from a call, from a guard, as the last line and by return; from an instance\'s guard forwarding its own call', async () => {
    await expectBehavior(named,
      { input: { id: '1', op: { guarded: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: { q: [2, { n: 3 }] }, ty: { q: ':Q' }, to: 'c' } },
      { input: { id: '2', op: { guarded: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: { q: [0, { n: 0 }] }, ty: { q: ':Q' }, to: 'c' } },
      { input: { id: '3', op: { guardedOwn: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '3', re: { q: [2, { n: 3 }] }, ty: { q: ':Q' }, to: 'c' } },
      { input: { id: '4', op: 'tail', fr: 'c' } },
      { output: { id: '4', re: { q: [2, { n: 3 }] }, ty: { q: ':Q' }, to: 'c' } },
      { input: { id: '5', op: 'ret', fr: 'c' } },
      { output: { id: '5', re: { q: [2, { n: 3 }] }, ty: { q: ':Q' }, to: 'c' } },
      { input: { id: '6', op: 'ownTail', fr: 'c' } },
      { output: { id: '6', re: { q: [2, { n: 3 }] }, ty: { q: ':Q' }, to: 'c' } },
      { input: { id: '7', op: 'ownRet', fr: 'c' } },
      { output: { id: '7', re: { q: [2, { n: 3 }] }, ty: { q: ':Q' }, to: 'c' } },
      { input: { id: '8', op: { viaGuard: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '8', re: { q: [2, { n: 3 }] }, ty: { q: ':Q' }, to: 'c' } },
      { input: { id: '9', op: { viaGuard: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '9', re: { q: [0, { n: 0 }] }, ty: { q: ':Q' }, to: 'c' } },
    );
  });
});
