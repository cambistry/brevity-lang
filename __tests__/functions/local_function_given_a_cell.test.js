import { expectBehavior } from '../helpers.js';

// A handler's own function given a cell of the file's (`inc!(*count)`) takes its address, as a
// file-level function does (src/entry_grants.js): each read a `$get`, each write a `$set`. A class's
// own cell granted is the instance's, by its address under the instance.
describe("a handler's own function given a file's cell", () => {
  const script = `
    count *Integer = 0
    @bump! = () -> {
      inc! = (target *Integer) -> { target <- target + 1 }
      inc!(*count)
    }
    @get = { return count }
    K = () -> *{
      k *Integer = 0
      @go! = {
        inc2! = (target *Integer) -> { target <- target + 5 }
        inc2!(*k)
        return k
      }
    }
    J = () -> *{
      j *Integer = 0
      inc3! = (target *Integer) -> { target <- target + 5 }
      @go! = {
        inc3!(*j)
        return j
      }
    }
    kk = K()
    jj = J()
    @inClass! = { return kk.go!() }
    @atClass! = { return jj.go!() }
  `;

  it('writes the cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bump!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'get', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it("writes a class's own cell, given it by a function in its handler", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inClass!', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it("writes a class's own cell, given it by a function at the class's level", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'atClass!', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});
