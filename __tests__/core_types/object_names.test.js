import { expectBehavior, compileSource, inNameOrder } from '../helpers.js';

// An Object's names are unique, and every target sends them sorted by name, whatever order
// they were written in (notes/object-model-2026-12-02.md).

describe('an Object\'s names, sorted on the wire', () => {
  const script = `
    @built = {
      o Object = (zed: 1, alpha: 2, mid: 3)
      return o
    }
    @replied = { return zed: 1, alpha: 2, mid: 3 }
    @nested = {
      inner Object = (b: 1, a: 2)
      return z: inner, y: "y"
    }
  `;

  it('an Object built in reverse order', async () => {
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

  it('an Object in a field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', from: 'c' } },
      { output: inNameOrder({ id: '1', re: [{ y: 'y', z: { a: 2, b: 1 } }], to: 'c', ty: [{ y: 'Text', z: 'Object' }] }) },
    );
  });
});

describe('an Object\'s names, unique', () => {
  it('an Object naming a field twice', () => {
    expect(() => compileSource(`
      @f = {
        o = (a: 1, a: 2)
        return o
      }
    `)).toThrow("'a' is named twice in an Object");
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
