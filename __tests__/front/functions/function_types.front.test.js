import { compileTree, functionIn, printContract } from '../helpers.js';
import { extract } from '../../../index.js';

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
      'pick replies ["Integer"], (Integer) -> (Integer), as a value ((Integer) -> (Integer), (Text) -> (Text))',
      'pick replies ["Text"], (Text) -> (Text), as a value ((Integer) -> (Integer), (Text) -> (Text))',
    ]);
  });
});

// An `else` clause takes any args, of any number, or none: its profile's args are a run of Anything
// (`['%many', 'Anything']`), in its type and its value's and in the service document, and a call
// through the value types by the clause its args fit.
describe("an else clause's profile", () => {
  const tree = compileTree(`
    k = (0 -> "zero", else -> 1)
    @many = { h = &k; return h("a", 1) }
    @none = { h = &k; return h() }
  `);
  const fns = tree.actors.find(a => a.name == null).functions;

  it('is a run of Anything', () => {
    expect(fns.filter(f => f.name === 'k').map(printContract)).toEqual([
      'k replies null, (Integer) -> (Text) | (Integer), as a value ((Integer) -> (Text) | (Integer), (...Anything) -> (Integer))',
      'k replies ["Integer"], (...Anything) -> (Integer), as a value ((Integer) -> (Text) | (Integer), (...Anything) -> (Integer))',
    ]);
  });

  it('is a run of Anything in the service document', () => {
    expect(extract(`@over = (0 -> "zero", else -> "n")`).interface.service.public.over).toEqual([
      { args: ['Integer'], re: ['Text'], writes: false },
      { args: [['%many', 'Anything']], re: ['Text'], writes: false },
    ]);
  });

  it('is what a call through the value fits, of two args or none', () => {
    expect([printContract(functionIn(tree, '@many')), printContract(functionIn(tree, '@none'))]).toEqual([
      '@many replies ["Integer"], () -> (Integer), as a value () -> (Integer)',
      '@none replies ["Integer"], () -> (Integer), as a value () -> (Integer)',
    ]);
  });
});
