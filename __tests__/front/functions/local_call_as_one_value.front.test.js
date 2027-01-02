import { compileTree, functionIn, printContract } from '../helpers.js';

// A call through a local function value, where one value belongs, is read as its one value, in
// its type (an `as`, src/as_check.js), as an own function's is: written to a cell, and given by a
// typed bind's `catch`, its block's last value and its label's alike.
describe('a local function value called where one value belongs', () => {
  const tree = compileTree(`
    @written = (m Integer) -> {
      n *Integer = 0
      g = (j Integer) -> j + 100
      n <- g(m)
      return n
    }
    @caught = (m Integer) -> {
      r Integer = catch #a {
        h = (j Integer) -> j * 10
        if (m > 9) #a(h(1))
        h(m)
      }
      return r
    }
  `);
  const caught = functionIn(tree, '@caught').body.find(s => s.value?.type === 'CatchExpr').value;
  const exit = (node) => (!node || typeof node !== 'object' ? null
    : node.type === 'LabelInvoke' ? node : Object.values(node).map(exit).find(Boolean) ?? null);

  it('is read as its value written to a cell', () => {
    const set = functionIn(tree, '@written').body.find(s => s.type === 'SetStatement');
    expect(printContract(set.value)).toEqual('as Integer "Integer"');
  });

  it("is read as its value as a typed bind's catch's last", () => {
    expect(printContract(caught.body.at(-1).expr)).toEqual('as Integer "Integer"');
  });

  it("is read as its value given to the catch's label", () => {
    expect(printContract(exit(caught.body).valueExpr)).toEqual('as Integer "Integer"');
  });
});
