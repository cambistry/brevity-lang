import { expectBehavior } from '../helpers.js';

// A tuple's tag on the wire is its shape, never a name (notes/tuple-2026-12-06.md): its entries'
// tags, the named ones' a map last, `[T]` reduced to `T` as `ty` is at every level
// (notes/plover-op-args-bracketed-re-collapsed-2026-12-11.md). In every slot: `Anything`, a tuple
// `| null`, a field, beside a value, an arg, and when it is built by an expression there.
describe('a tuple\'s tag', () => {
  const script = `
    use Sink = "Sink" as { take (Integer, (Integer, b: Text)) -> () }
    @field = (k Integer) -> {
      return r: (k, b: "x")
    }
    @any = (k Integer) -> {
      ...o = (k, b: "x")
      x Anything = o
      return v: x
    }
    @maybe = (k Integer) -> {
      x = if (k > 0) (k, b: "x") else null
      return v: x
    }
    @named = {
      return v: (a: 1)
    }
    Box = () -> *{
      @pair = (k Integer) -> {
        if (k > 0) { return (a: k, b: "x"), 1 }
        return v: (a: 0)
      }
      @nest = (k Integer) -> {
        if (k > 0) { return v: ((a: k), 2) }
        return (((a: 0), 1), 2)
      }
    }
    Box2 = () -> *{
      @two = (x Anything, k Integer) -> (x, k + 1)
    }
    box = Box()
    @destr = {
      b = Box2()
      v, k = b.two((a: 1, b: "x"), 4)
      return v, k
    }
    @nested = { return v: ((a: 1), 2) }
    @nestedPos = { return ((a: 1), 2), 3 }
    two = () -> { return (a: 1), 2 }
    @fromCall = {
      ...t = two()
      return v: t
    }
    @inLambda = {
      f = () -> { return v: ((a: 1), 2) }
      return f()
    }
    @deep = { return v: (((a: 1), 2), 3) }
    @anyOne = {
      ...o = (a: 1)
      x Anything = o
      return v: x
    }
    @inClass = (k Integer) -> box.pair(k)
    @nestInClass = (k Integer) -> box.nest(k)
    @beside = { return (a: 1, b: "x"), 2 }
    @namedBeside = { return (p: (a: 1, b: "x"), k: 5) }
    @sent = (k Integer) -> {
      Sink.take(1, (k, b: "x"))
      return 1
    }
  `;

  it('a field, an Anything and a shape | null slot: its shape', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { field: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: { r: [4, { b: 'x' }] }, ty: { r: ['Integer', { b: 'Text' }] }, to: 'c' } },
      { input: { id: '2', op: { any: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: { v: [4, { b: 'x' }] }, ty: { v: ['Integer', { b: 'Text' }] }, to: 'c' } },
      { input: { id: '3', op: { maybe: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: { v: [4, { b: 'x' }] }, ty: { v: ['Integer', { b: 'Text' }] }, to: 'c' } },
      { input: { id: '4', op: 'named', fr: 'c' } },
      { output: { id: '4', re: { v: { a: 1 } }, ty: { v: { a: 'Integer' } }, to: 'c' } },
    );
  });

  it('beside a value, positional and named: its shape, reduced', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'beside', fr: 'c' } },
      { output: { id: '1', re: [{ a: 1, b: 'x' }, 2], ty: [{ a: 'Integer', b: 'Text' }, 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'namedBeside', fr: 'c' } },
      { output: { id: '2', re: { p: { a: 1, b: 'x' }, k: 5 }, ty: { p: { a: 'Integer', b: 'Text' }, k: 'Integer' }, to: 'c' } },
    );
  });

  it('a Tuple in a Tuple, in a named slot and a positional one: each value as itself, each tag reduced', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', fr: 'c' } },
      { output: { id: '1', re: { v: [{ a: 1 }, 2] }, ty: { v: [{ a: 'Integer' }, 'Integer'] }, to: 'c' } },
      { input: { id: '2', op: 'nestedPos', fr: 'c' } },
      { output: { id: '2', re: [[{ a: 1 }, 2], 3], ty: [[{ a: 'Integer' }, 'Integer'], 'Integer'], to: 'c' } },
    );
  });

  it("held from a reply, a lambda's reply, and three deep: each value as itself, each tag reduced", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fromCall', fr: 'c' } },
      { output: { id: '1', re: { v: [{ a: 1 }, 2] }, ty: { v: [{ a: 'Integer' }, 'Integer'] }, to: 'c' } },
      { input: { id: '2', op: 'inLambda', fr: 'c' } },
      { output: { id: '2', re: { v: [{ a: 1 }, 2] }, ty: { v: [{ a: 'Integer' }, 'Integer'] }, to: 'c' } },
      { input: { id: '3', op: 'deep', fr: 'c' } },
      { output: { id: '3', re: { v: [[{ a: 1 }, 2], 3] }, ty: { v: [[{ a: 'Integer' }, 'Integer'], 'Integer'] }, to: 'c' } },
    );
  });

  it('in an Anything slot, and taken apart from an instance\'s reply: its shape, reduced', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destr', fr: 'c' } },
      { output: { id: '1', re: [{ a: 1, b: 'x' }, 5], ty: [{ a: 'Integer', b: 'Text' }, 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'anyOne', fr: 'c' } },
      { output: { id: '2', re: { v: { a: 1 } }, ty: { v: { a: 'Integer' } }, to: 'c' } },
    );
  });

  it("in a class's function, after a guard and at its tail: its shape, reduced", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inClass: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [{ a: 3, b: 'x' }, 1], ty: [{ a: 'Integer', b: 'Text' }, 'Integer'], to: 'c' } },
      { input: { id: '2', op: { inClass: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: { v: { a: 0 } }, ty: { v: { a: 'Integer' } }, to: 'c' } },
      { input: { id: '3', op: { nestInClass: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: { v: [{ a: 3 }, 2] }, ty: { v: [{ a: 'Integer' }, 'Integer'] }, to: 'c' } },
      { input: { id: '4', op: { nestInClass: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: [[{ a: 0 }, 1], 2], ty: [[{ a: 'Integer' }, 'Integer'], 'Integer'], to: 'c' } },
    );
  });

  it('an arg built by an expression: its shape', async () => {
    await expectBehavior(script,
      { input: { id: 's', op: { sent: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', op: { take: [1, [4, { b: 'x' }]] }, ty: ['Integer', ['Integer', { b: 'Text' }]], to: 'Sink', fr: ':sent' } },
      { input: { id: '1', re: [], ty: [], fr: 'Sink' } },
      { output: { id: 's', re: 1, ty: 'Integer', to: 'c' } },
    );
  });
});
