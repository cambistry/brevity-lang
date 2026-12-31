import { compileTree, functionIn, printContract } from '../helpers.js';

// A declared function's types, decided once in the front end (src/carried_ty.js tagFunctions;
// notes/codegen-decides-nothing-2026-12-22.md decision 2): its reply's tags, a value's each,
// null when it replies nothing; its clause's type; and its type as a value, every
// clause's of its name.
describe("a declared function's types", () => {
  const tree = compileTree(`
    @v *Integer = 0
    @get = (n Integer) -> n + 1
    @pair = { return 1, "a" }
    @named = () : (ok: Boolean) -> { return ok: true }
    @put! = (n Integer) -> { @v <- n }
    pick = (n Integer) -> n
    pick << (t Text) -> t
    @go = { return pick("a") }
  `);
  const fns = tree.actors.find(a => a.name == null).functions;

  it('one reply value: its tag', () => {
    expect(printContract(functionIn(tree, '@get'))).toBe('@get replies ["Integer"], (Integer) -> (Integer), as a value (Integer) -> (Integer)');
  });

  it('a named reply: its names', () => {
    expect(printContract(functionIn(tree, '@named'))).toBe('@named replies [{"ok":"Boolean"}], () -> (ok: Boolean), as a value () -> (ok: Boolean)');
  });

  it('two reply values: a tag each', () => {
    expect(printContract(functionIn(tree, '@pair'))).toBe('@pair replies ["Integer","Text"], () -> (Integer, Text), as a value () -> (Integer, Text)');
  });

  it('a write replying nothing', () => {
    expect(printContract(functionIn(tree, '@put!'))).toBe('@put! replies null, (Integer) => (), as a value (Integer) => ()');
  });

  it("an overload: each clause its own, and as a value every clause's", () => {
    expect(fns.filter(f => f.name === 'pick').map(printContract)).toEqual([
      'pick replies ["Integer"], (Integer) -> (Integer), as a value ((Integer) -> (Integer), (Text) -> (Text)), clause 0',
      'pick replies ["Text"], (Text) -> (Text), as a value ((Integer) -> (Integer), (Text) -> (Text)), clause 1',
    ]);
  });
});
