import { expectBehavior } from '../helpers.js';

// A handler's own function given a cell of the file's (`inc!(*count)`) takes its address, as a
// file-level function does (src/entry_grants.js): each read a `$get`, each write a `$set`. Given it
// in a lambda in the handler, it's the same function, and takes the address alike.
describe("a handler's own function given a file's cell", () => {
  const script = `
    count *Integer = 0
    @bump! = () -> {
      inc! = (target *Integer) -> { target <- target + 1 }
      inc!(*count)
    }
    @viaLam! = {
      inc2! = (target *Integer) -> { target <- target + 1 }
      f! = () -> { inc2!(*count) }
      f!()
      return count
    }
    @get = { return count }
  `;

  it('writes the cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bump!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'get', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('writes the cell, given it in a lambda in the handler', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaLam!', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });
});
