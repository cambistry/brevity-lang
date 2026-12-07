import { compileSource, expectBehavior } from '../helpers.js';

// `Tuple.put(o, k, v)`: a new Tuple, with the field named `k` holding `v`; `o` is unchanged.
// `Tuple.get(o, k)`: the field named `k`, `null` if absent. `k` is Text, computed at runtime
// (notes/object-model-2026-12-02.md). On a cell, `obj.put!(k, v)` is `obj <- Tuple.put(obj, k, v)`.
describe('Tuple.put and Tuple.get', () => {
  const script = `
    type P(Integer, n: Integer)
    g = () -> (7, n: 2)
    obj *Tuple = Tuple(key: "val")

    @put = (k Text, v Text) -> {
      o Tuple = (1, a: "x")
      p Tuple = Tuple.put(o, k, v)
      t Text = Tuple.get(p, k)
      a Text = Tuple.get(p, "a")
      before Boolean = Tuple.has(o, k)
      return t, a, before
    }
    @absent = (k Text) -> {
      o Tuple = (a: 1)
      return Tuple.get(o, k)
    }
    @add! = (k Text, v Text) -> { obj <- obj.put(k, v) }
    @set! = (k Text, v Text) -> { obj.put!(k, v) }
    @read = (k Text) -> {
      t Text = obj.get(k)
      return t
    }

    @field = {
      p P = P(1, n: 2)
      return Tuple.get(p, "n")
    }
    @replied = { return Tuple.get(g(), "n") }
    @kept = {
      p P = P(1, n: 2)
      q P = Tuple.put(p, "n", 5)
      return q.n
    }
    @widened = {
      p P = P(1, n: 2)
      return Tuple.put(p, "m", "x")
    }
    @added = {
      p P = P(1, n: 2)
      return Tuple.get(Tuple.put(p, "m", "x"), "m")
    }
    @opened = (k Text) -> {
      p P = P(1, n: 2)
      return Tuple.put(p, k, "x")
    }
  `;

  it('put gives a new Tuple with the field set, its other fields kept, the first unchanged', async () => {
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
      { input: { id: '4', test: { get: '~obj' }, from: 't' } },
      { output: { id: '4', re: [{ b: 'x', c: 'y', key: 'val' }], ty: [[{ b: 'Text', c: 'Text', key: 'Text' }]], to: 't' } },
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

describe('Tuple.put and Tuple.get — compile errors', () => {
  it('a key is a Text name', () => {
    expect(() => compileSource('@f = {\n  o Tuple = (a: 1)\n  p Tuple = Tuple.put(o, 1, 2)\n  return p\n}\n'))
      .toThrow("'Tuple.put' takes a key, a Text name, got an Integer");
    expect(() => compileSource('@f = {\n  o Tuple = (a: 1)\n  x Integer = Tuple.get(o, 1)\n  return x\n}\n'))
      .toThrow("'Tuple.get' takes a key, a Text name, got an Integer");
  });

  it('put! is a cell\'s', () => {
    expect(() => compileSource('@f = {\n  o Tuple = (a: 1)\n  o.put!("b", 2)\n  return o\n}\n')).toThrow();
  });
});
