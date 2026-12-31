import { compileTree, functionIn } from '../helpers.js';

// A local function granted a cell of the actor's own (`inc!(*count)`) takes addresses, as one
// granted an entry does (src/entry_grants.js): its ref param holds the cell's address. One
// granted only a local ref keeps it in place.
describe('a local function granted a cell', () => {
  const tree = compileTree(`
    count *Integer = 0
    @bump! = () -> {
      inc! = (target *Integer) -> { target <- target + 1 }
      inc!(*count)
    }
    @inPlace! = () -> {
      n *Integer = 0
      inc! = (target *Integer) -> { target <- target + 1 }
      inc!(*n)
      return n
    }
  `);
  const param = (fn) => functionIn(tree, fn).body.find(s => s.value?.type === 'Function').value.params[0];

  it("of the actor's own holds its address", () => {
    expect(param('@bump!')).toEqual(expect.objectContaining({ typeEnc: 'Actor', grant: { sigil: '*', of: 'Integer' } }));
  });

  it('of a local ref holds the ref in place', () => {
    expect(param('@inPlace!')).toEqual(expect.objectContaining({ typeEnc: 'Integer', ref: true }));
    expect(param('@inPlace!').grant).toBeUndefined();
  });
});
