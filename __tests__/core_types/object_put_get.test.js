import { compileSource, expectBehavior } from '../helpers.js';

// `Object.put(o, k, v)`: a new Object, with the field named `k` holding `v`; `o` is unchanged.
// `Object.get(o, k)`: the field named `k`, `null` if absent. `k` is Text, computed at runtime
// (notes/object-model-2026-12-02.md). On a cell, `obj.put!(k, v)` is `obj <- Object.put(obj, k, v)`.
describe('Object.put and Object.get', () => {
  const script = `
    type P(Integer, n: Integer)
    g = () -> (7, n: 2)
    obj *Object = Object(key: "val")

    @put = (k Text, v Text) -> {
      o Object = (1, a: "x")
      p Object = Object.put(o, k, v)
      t Text = Object.get(p, k)
      a Text = Object.get(p, "a")
      before Boolean = Object.has(o, k)
      return t, a, before
    }
    @absent = (k Text) -> {
      o Object = (a: 1)
      return Object.get(o, k)
    }
    @add! = (k Text, v Text) -> { obj <- obj.put(k, v) }
    @set! = (k Text, v Text) -> { obj.put!(k, v) }
    @read = (k Text) -> {
      t Text = obj.get(k)
      return t
    }
    @all = { return obj }

    @field = {
      p P = P(1, n: 2)
      return Object.get(p, "n")
    }
    @replied = { return Object.get(g(), "n") }
    @kept = {
      p P = P(1, n: 2)
      q P = Object.put(p, "n", 5)
      return q.n
    }
    @widened = {
      p P = P(1, n: 2)
      return Object.put(p, "m", "x")
    }
    @added = {
      p P = P(1, n: 2)
      return Object.get(Object.put(p, "m", "x"), "m")
    }
    @opened = (k Text) -> {
      p P = P(1, n: 2)
      return Object.put(p, k, "x")
    }
  `;

  it('put gives a new Object with the field set, its other fields kept, the first unchanged', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['b', 'y'], 'put'], ty: [['Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['y', 'x', false], ty: ['Text', 'Text', 'Boolean'], to: 'c' } },
      { input: { id: '2', op: [['a', 'z'], 'put'], ty: [['Text', 'Text']], from: 'c' } },
      { output: { id: '2', re: ['z', 'z', true], ty: ['Text', 'Text', 'Boolean'], to: 'c' } },
    );
  });

  it('get of a field it lacks is null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['b'], 'absent'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [null], ty: ['null'], to: 'c' } },
    );
  });

  it('on a cell: put replaces it with what it gives, put! is that, get reads it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['b', 'x'], 'add!'], ty: [['Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: [['c', 'y'], 'set!'], ty: [['Text', 'Text']], from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '3', op: [['c'], 'read'], ty: [['Text']], from: 'c' } },
      { output: { id: '3', re: ['y'], ty: ['Text'], to: 'c' } },
      { input: { id: '4', op: 'all', from: 'c' } },
      { output: { id: '4', re: [{ b: 'x', c: 'y', key: 'val' }], ty: ['Object'], to: 'c' } },
    );
  });

  it('get by a name a known shape holds gives that field\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'field', from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'replied', from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('put by a name the shape holds keeps the shape; by another, adds it; by a computed one, opens it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'kept', from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'widened', from: 'c' } },
      { output: { id: '2', re: [1, { m: 'x', n: 2 }], ty: ['Integer', { m: 'Text', n: 'Integer' }], to: 'c' } },
      { input: { id: '3', op: 'added', from: 'c' } },
      { output: { id: '3', re: ['x'], ty: ['Text'], to: 'c' } },
      { input: { id: '4', op: [['m'], 'opened'], ty: [['Text']], from: 'c' } },
      { output: { id: '4', re: [1, { m: 'x', n: 2 }], ty: ['Integer', { m: 'Text', n: 'Integer' }], to: 'c' } },
    );
  });
});

describe('Object.put and Object.get — compile errors', () => {
  it('a key is a Text name', () => {
    expect(() => compileSource('@f = {\n  o Object = (a: 1)\n  p Object = Object.put(o, 1, 2)\n  return p\n}\n'))
      .toThrow("'Object.put' takes a key, a Text name, got an Integer");
    expect(() => compileSource('@f = {\n  o Object = (a: 1)\n  x Integer = Object.get(o, 1)\n  return x\n}\n'))
      .toThrow("'Object.get' takes a key, a Text name, got an Integer");
  });

  it('put! is a cell\'s', () => {
    expect(() => compileSource('@f = {\n  o Object = (a: 1)\n  o.put!("b", 2)\n  return o\n}\n')).toThrow();
  });
});
