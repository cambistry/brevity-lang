import { compileSource, expectBehavior } from '../helpers.js';

// `Object.has(o, k)`: whether an Object has a field named `k` (Text), or a positional at index `k`
// (Integer), whatever it holds. A missing key and a key holding `null` both read `null`
// (`o["b"]`); `has` tells them apart.
describe('Object.has', () => {
  const script = `
    g = () -> (7, n: null)
    @named = (k Text) -> {
      o Object = (1, a: 1, b: null)
      h Boolean = Object.has(o, k)
      return h
    }
    @at = (i Integer) -> {
      o Object = (1, 2, a: 1)
      h Boolean = Object.has(o, i)
      return h
    }
    @replied = (k Text) -> {
      o Object = g()
      h Boolean = Object.has(o, k)
      return h
    }
  `;

  it('a key holding a value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['a'], 'named'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [true], ty: ['Boolean'], to: 'c' } },
    );
  });

  it('a key holding null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['b'], 'named'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [true], ty: ['Boolean'], to: 'c' } },
    );
  });

  it('a missing key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['c'], 'named'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [false], ty: ['Boolean'], to: 'c' } },
    );
  });

  it('a positional by its index, and one past the end or before the start', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'at'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [true], ty: ['Boolean'], to: 'c' } },
      { input: { id: '2', op: [[2], 'at'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [false], ty: ['Boolean'], to: 'c' } },
      { input: { id: '3', op: [[-1], 'at'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [false], ty: ['Boolean'], to: 'c' } },
    );
  });

  it('on an Object a call replied', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['n'], 'replied'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [true], ty: ['Boolean'], to: 'c' } },
      { input: { id: '2', op: [['m'], 'replied'], ty: [['Text']], from: 'c' } },
      { output: { id: '2', re: [false], ty: ['Boolean'], to: 'c' } },
    );
  });
});

describe('Object.has — compile errors', () => {
  it('Object has only the functions it has', () => {
    expect(() => compileSource('@f = {\n  o Object = (a: 1)\n  b Boolean = Object.zork(o, "a")\n  return b\n}\n'))
      .toThrow("'Object' has no method 'zork'");
  });

  it('its key is a Text name or an Integer index', () => {
    expect(() => compileSource('@f = {\n  o Object = (a: 1)\n  b Boolean = Object.has(o, 2.5)\n  return b\n}\n'))
      .toThrow("'Object.has' takes a key: a Text name or an Integer index, got a Decimal");
  });

  it('it asks an Object', () => {
    expect(() => compileSource('@f = (t Text) -> {\n  b Boolean = Object.has(t, "a")\n  return b\n}\n'))
      .toThrow("'Object.has' takes an Object, got a Text");
  });
});

// An Object on the wire keeps a field holding null, named or positional, as null: absent is not
// null (notes/object-model-2026-12-02.md). Its receiver has the field, holding null; one the
// sender never held, it hasn't.
describe('an Object holding null, sent and received', () => {
  const script = `
    use Svc = "Svc" as { get () -> (Object) }
    @obj = () -> (null, 2, k: null)
    @got = {
      o Object = Svc.get()
      h Boolean = Object.has(o, "k")
      v Integer? = Object.get(o, "k")
      return h: h, isNull: v == null
    }
  `;

  it('goes out with its nulls in place', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'obj', from: 'c' } },
      { output: { id: '1', re: [null, 2, { k: null }], ty: ['null', 'Integer', { k: 'null' }], to: 'c' } },
    );
  });

  it('comes in with them: the field there, holding null', async () => {
    await expectBehavior(script,
      { input: { id: 'g', op: 'got', from: 'c' } },
      { output: { id: '1', op: 'get', to: 'Svc', from: ':got' } },
      { input: { id: '1', re: [null, 2, { k: null }], ty: ['null', 'Integer', { k: 'null' }], from: 'Svc' } },
      { output: { id: 'g', re: [{ h: true, isNull: true }], ty: [{ h: 'Boolean', isNull: 'Boolean' }], to: 'c' } },
    );
  });

  it('and one the sender never held, not there', async () => {
    await expectBehavior(script,
      { input: { id: 'g', op: 'got', from: 'c' } },
      { output: { id: '1', op: 'get', to: 'Svc', from: ':got' } },
      { input: { id: '1', re: [null, 2], ty: ['null', 'Integer'], from: 'Svc' } },
      { output: { id: 'g', re: [{ h: false, isNull: true }], ty: [{ h: 'Boolean', isNull: 'Boolean' }], to: 'c' } },
    );
  });
});
