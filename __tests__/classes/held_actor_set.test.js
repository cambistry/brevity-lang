import { expectBehavior } from '../helpers.js';

// A file's name holding an actor, with no `*`, is that actor: `b <- v` is its `set`, as a local's
// is (pointer_cells); `b` still holds the one Box.
describe("a file's name holding an actor, written", () => {
  const script = `
    Box = (x Integer) -> *{
      set = (v Integer) -> { x <- v }
      @get = { return x }
    }
    b Box = Box(0)
    @go! = (n Integer) -> { b <- n }
    @read = () -> b.get()
  `;

  it("is the actor's set", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'go!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'read', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});
