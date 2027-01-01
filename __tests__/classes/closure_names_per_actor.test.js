import { expectBehavior } from '../helpers.js';

// A function with no params that reads a cell is its actor's closure, named `@0`, `@1`, … in that
// actor (src/extract_passes.js assignClosureAddresses): the file's `label` and the class's `size`
// are each their actor's `@0`. A call reaches the function its name resolves to, in its own actor,
// and replies what that one does.
describe("a class's closure and the file's, of one name", () => {
  const script = `
    c *Text = "a"
    label = () : Text -> "#{c}!"
    Box = (@n: Integer) -> *{
      m *Integer = n
      size = () : Integer -> m * 2
      @size = () -> size()
    }
    @go = () -> {
      b = Box(n: 4)
      t Text = label()
      return t, b.size()
    }
  `;

  it("each call replies its own actor's function's value", async () => {
    await expectBehavior(script, { input: { id: '1', op: 'go', fr: 'c' } }, { output: { id: '1', ty: ['Text', 'Integer'], re: ['a!', 8], to: 'c' } });
  });
});
