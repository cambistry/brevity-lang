import { expectBehavior, compileSource, inNameOrder } from '../helpers.js';

// A Tuple's names are unique, and every target sends them sorted by name, whatever order
// they were written in (notes/object-model-2026-12-02.md).

describe('a Tuple\'s names, sorted on the wire', () => {
  const script = `
    @built = {
      o Tuple = (zed: 1, alpha: 2, mid: 3)
      return o
    }
    @replied = { return zed: 1, alpha: 2, mid: 3 }
    @nested = {
      inner Tuple = (b: 1, a: 2)
      return z: inner, y: "y"
    }
  `;

  it('a Tuple built in reverse order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'built', from: 'c' } },
      { output: inNameOrder({ id: '1', re: [{ alpha: 2, mid: 3, zed: 1 }], to: 'c', ty: [{ alpha: 'Integer', mid: 'Integer', zed: 'Integer' }] }) },
    );
  });

  it('a reply\'s named fields', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'replied', from: 'c' } },
      { output: inNameOrder({ id: '1', re: [{ alpha: 2, mid: 3, zed: 1 }], to: 'c', ty: [{ alpha: 'Integer', mid: 'Integer', zed: 'Integer' }] }) },
    );
  });

  it('a Tuple in a field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', from: 'c' } },
      { output: inNameOrder({ id: '1', re: [{ y: 'y', z: { a: 2, b: 1 } }], to: 'c', ty: [{ y: 'Text', z: [{ a: 'Integer', b: 'Integer' }] }] }) },
    );
  });
});

// A reply that spreads a Tuple beside other fields replies them all; a name two of them give
// is an error when it runs.
describe('a reply\'s spreads and the fields beside them', () => {
  const script = `
    @plus = {
      a Tuple = (x: 1, y: 2)
      return ...a, z: 3
    }
    @two = {
      a Tuple = (x: 1)
      b Tuple = (y: 2)
      return ...a, ...b
    }
    @clash = {
      a Tuple = (x: 1, z: 9)
      return ...a, z: 3
    }
    both = () -> {
      a Tuple = (m: 2)
      return ...a, n: 1
    }
  `;

  it('a spread and a field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'plus', from: 'c' } },
      { output: inNameOrder({ id: '1', re: [{ x: 1, y: 2, z: 3 }], to: 'c', ty: [{ x: 'Integer', y: 'Integer', z: 'Integer' }] }) },
    );
  });

  it('two spreads', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'two', from: 'c' } },
      { output: inNameOrder({ id: '1', re: [{ x: 1, y: 2 }], to: 'c', ty: [{ x: 'Integer', y: 'Integer' }] }) },
    );
  });

  it('a name a spread gives again is an error', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'clash', from: 'c' } },
      { output: { id: '1', ex: { clash: 'error' }, to: 'c' } },
    );
  });

  it('a function\'s return, spread beside a field', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: '~both' }, from: 't' } },
      { output: inNameOrder({ id: '1', re: [{ m: 2, n: 1 }], to: 't', ty: [{ m: 'Integer', n: 'Integer' }] }) },
    );
  });
});

// A Tuple is unpacked by the shape the compiler knows or by the message's `ty`, never by
// looking at the value: a Tuple last among positional values is one of them.
describe('a Tuple, a positional value', () => {
  const script = `
    @last = (n Integer, o Tuple) -> {
      return o
    }
    both = (a Tuple) -> {
      return ...a, n: 1
    }
    @viaFn = {
      given Tuple = (m: 2)
      o Tuple = both(given)
      return o
    }
  `;

  it('last among an op\'s args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1, { a: 2 }], 'last'], ty: [['Integer', [{ a: 'Integer' }]]], from: 'c' } },
      { output: { id: '1', re: [{ a: 2 }], to: 'c', ty: [{ a: 'Integer' }] } },
    );
  });

  it('the one arg of an own call', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaFn', from: 'c' } },
      { output: inNameOrder({ id: '1', re: [{ m: 2, n: 1 }], to: 'c', ty: [{ m: 'Integer', n: 'Integer' }] }) },
    );
  });
});

describe('a Tuple\'s names, unique', () => {
  it('a Tuple naming a field twice', () => {
    expect(() => compileSource(`
      @f = {
        o Tuple = (a: 1, a: 2)
        return o
      }
    `)).toThrow("'a' is named twice in a Tuple");
  });

  it('a reply naming a field twice', () => {
    expect(() => compileSource('@f = { return a: 1, a: 2 }')).toThrow("'a' is named twice in a reply");
  });

  it('a construction or call naming an arg twice', () => {
    expect(() => compileSource(`
      type P(x: Integer)
      @f = {
        p P = P(x: 1, x: 2)
        return p
      }
    `)).toThrow("'x' is named twice");
  });
});
