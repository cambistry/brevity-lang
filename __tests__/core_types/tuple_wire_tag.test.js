import { expectBehavior } from '../helpers.js';

// A tuple's tag on the wire is its shape, never a name (notes/tuple-2026-12-06.md): its entries'
// tags, always a list, the named ones' a map last, so it is never taken for an arg list's named
// tags. In every slot: typed by its shape, `Anything`, a shape `| null`, a field, an arg, and when
// it is built by an expression there.
describe('a tuple\'s tag', () => {
  const script = `
    use Sink = "Sink" as { take (Integer, (Integer, b: Text)) -> () }
    @field = (k Integer) -> {
      return r: (k, b: "x")
    }
    @any = (k Integer) -> {
      o = (k, b: "x")
      x Anything = o
      return v: x
    }
    @maybe = (k Integer) -> {
      x (Integer, b: Text) | null = if (k > 0) (k, b: "x") else null
      return v: x
    }
    @named = {
      return v: (a: 1)
    }
    @sent = (k Integer) -> {
      Sink.take(1, (k, b: "x"))
      return 1
    }
  `;

  it('a field, an Anything and a shape | null slot: its shape', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'field'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [{ r: [4, { b: 'x' }] }], ty: [{ r: ['Integer', { b: 'Text' }] }], to: 'c' } },
      { input: { id: '2', op: [[4], 'any'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [{ v: [4, { b: 'x' }] }], ty: [{ v: ['Integer', { b: 'Text' }] }], to: 'c' } },
      { input: { id: '3', op: [[4], 'maybe'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [{ v: [4, { b: 'x' }] }], ty: [{ v: ['Integer', { b: 'Text' }] }], to: 'c' } },
      { input: { id: '4', op: 'named', from: 'c' } },
      { output: { id: '4', re: [{ v: { a: 1 } }], ty: [{ v: [{ a: 'Integer' }] }], to: 'c' } },
    );
  });

  it('an arg built by an expression: its shape', async () => {
    await expectBehavior(script,
      { input: { id: 's', op: [[4], 'sent'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', op: [[1, [4, { b: 'x' }]], 'take'], ty: [['Integer', ['Integer', { b: 'Text' }]]], to: 'Sink', from: ':sent' } },
      { input: { id: '1', re: [], ty: [], from: 'Sink' } },
      { output: { id: 's', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
});
