import { expectBehavior } from '../helpers.js';

// An instance's function value, replied out of the file, goes out at its root path with its
// function's tag (notes/addresses-are-rooted-at-the-file-2026-12-19.md): an overload's whose
// `else` takes Anything as much as a single lambda's. One passed through a param declared wider
// than it (`() -> (Anything)`) keeps its own.
describe("an instance's function value replied out of the file", () => {
  const script = `
    Box = () -> *{
      @mk = {
        g = ((x Integer) -> x + 10, else -> 0)
        return &g
      }
      @mk1 = {
        g = (x Integer) -> x + 10
        return &g
      }
    }
    b = Box()
    @boxed = { return b.mk() }
    @boxedTail = { b.mk() }
    @boxed1 = { return b.mk1() }
    g5 = () -> 5
    id = (f () -> (Anything)) -> f
    @viaId = { return id(&g5) }
  `;

  it("is an overload's address with its tag, returned or as the tail, and a lambda's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'boxed', fr: 'c' } },
      { output: { id: '1', re: '#<:~Box:1:mk:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: [['%many', 'Anything']], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'boxedTail', fr: 'c' } },
      { output: { id: '2', re: '#<:~Box:1:mk:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: [['%many', 'Anything']], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '3', op: 'boxed1', fr: 'c' } },
      { output: { id: '3', re: '#<:~Box:1:mk1:g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
    );
  });

  it("passed through a param declared wider than it, goes with its own tag", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaId', fr: 'c' } },
      { output: { id: '1', re: '#<:~g5>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
    );
  });
});
