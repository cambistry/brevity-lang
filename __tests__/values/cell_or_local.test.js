import { compileSource } from '../helpers.js';

// In one block a name is a local or a cell, not both, and a block declares a cell once. A local
// bound again is a rebinding, and a cell's write (`i <- …`) binds nothing. An inner block's
// bindings are its own.

describe('a name in one block — compiles', () => {
  it('a local bound again, and a cell written after its declaration', () => {
    expect(() => compileSource(`
@body = {
  a = 1
  a = a + 1
  i *Integer = 0
  i <- a
  return i: i
}
`)).not.toThrow();
  });
});
