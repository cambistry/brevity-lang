import { expectBehavior } from '../helpers.js';

// A class's private functions are its own: a local function the file actor binds under the same
// name is that local, and the class's call reaches its own.
describe("a class's function names are its own", () => {
  const script = `
    Reader = *() -> {
      mk = (n Integer) -> n * 10
      @read = (n Integer) -> mk(n)
    }
    @handler = (n Integer) -> {
      mk = (m Integer) -> m + 1
      k = mk(n)
      return k
    }
    @viaClass = (n Integer) -> { return Reader().read(n) }
    Writer = *() -> {
      @write = (n Integer) -> {
        mk = (m Integer) -> m + 2
        k = mk(n)
        return k
      }
    }
    @viaWriter = (n Integer) -> { return Writer().write(n) }
  `;

  it("a handler's local named as a class's function is the local", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { handler: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it("another class's local named as it is the local", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaWriter: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it("the class's call reaches its own", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaClass: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 20, ty: 'Integer', to: 'c' } },
    );
  });
});
