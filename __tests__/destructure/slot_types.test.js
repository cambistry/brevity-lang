import { compileSource, expectBehavior } from '../helpers.js';

// A destructure is a bind like any other: each name takes its slot's type
// (notes/every-name-is-typed-2026-12-08.md), so a reply of the names goes out typed.
describe('a destructure\'s names take their slots\' types', () => {
  const script = `
    Box = *(n Integer) -> {
      @get = () -> result: n
      @both = () -> { return n, "box" }
    }
    pair = (s Anything) : (Text, Integer) -> { s as Text, 2 }

    @instance = {
      b = Box(1)
      :result = b.get()
      n, label = b.both()
      return :result, :n, :label
    }

    @declared = {
      x, y = pair("a")
      return :x, :y
    }
  `;

  it('a call on an instance, by its class\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'instance', from: 'c' } },
      { output: { id: '1', re: [{ result: 1, n: 1, label: 'box' }], ty: [{ result: 'Integer', n: 'Integer', label: 'Text' }], to: 'c' } },
    );
  });

  it('a call of a function that declares its reply\'s shape', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'declared', from: 'c' } },
      { output: { id: '2', re: [{ x: 'a', y: 2 }], ty: [{ x: 'Text', y: 'Integer' }], to: 'c' } },
    );
  });
});

describe('a destructure\'s name no slot types — compile errors', () => {
  it('a call of a function value of no known reply', () => {
    expect(() => compileSource(`
      run = (h Function) -> {
        a, b = h()
        return a
      }
    `)).toThrow("'a' needs a type: nothing gives its slot one. Write it: 'a T'");
  });
});
