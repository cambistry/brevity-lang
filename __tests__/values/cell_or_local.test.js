import { compileSource } from '../helpers.js';

// In one block a name is a local or a cell, not both, and a block declares a cell once. A local
// bound again is a rebinding, and a cell's write (`i <- …`) binds nothing. An inner block's
// bindings are its own.

describe('a name in one block — compile errors', () => {
  it('a local, then a cell of its name, in a body', () => {
    expect(() => compileSource(`
@body = {
  i = 3
  k Integer = i + 1
  i *Integer = 0
  return k: k
}
`)).toThrow("'i' is bound as a local on line 3 and declared a cell on line 5: in one block a name is a local or a cell, not both. Give one another name (line 5)");
  });

  it("a destructure's name, then a cell of it, in a body", () => {
    expect(() => compileSource(`
@body = {
  a, b = 1, 2
  a *Integer = 0
  return b: b
}
`)).toThrow("'a' is bound as a local on line 3 and declared a cell on line 4: in one block a name is a local or a cell, not both. Give one another name (line 4)");
  });

  it("a local, then a cell of its name, at an actor's level", () => {
    expect(() => compileSource(`
i = 3
i *Integer = 0
@g = { return i }
`)).toThrow("'i' is bound as a local on line 2 and declared a cell on line 3: in one block a name is a local or a cell, not both. Give one another name (line 3)");
  });

  it("a cell, then a local of its name, at an actor's level", () => {
    expect(() => compileSource(`
i *Integer = 0
i = 3
@g = { return i }
`)).toThrow("'i' is declared a cell on line 2 and bound as a local on line 3: in one block a name is a local or a cell, not both. Give one another name (line 3)");
  });

  it("a cell declared twice at an actor's level", () => {
    expect(() => compileSource(`
i *Integer = 0
i *Integer = 1
@g = { return i }
`)).toThrow("'i' is declared a cell on line 2 and again on line 3: a block declares a cell once (line 3)");
  });
});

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
