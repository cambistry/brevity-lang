import { compileTree, functionIn, printContract } from '../helpers.js';

// An operator on a value of Anything or a union takes its kind from what the value holds, as it
// runs (src/slot_tags.js heldOperand); on values of one type, from that type.
describe('an operand held as Anything or a union', () => {
  const tree = compileTree(`
    @union = (a Integer | Float) -> a < 3
    @anything = (a Anything) -> a == 2
    @one = (a Float) -> a < 3
  `);
  // The reply's one value: the operator.
  const op = (name) => printContract(functionIn(tree, name).body.at(-1).fields[0].expr);

  it('marks an operator on a union', () => {
    expect(op('@union')).toEqual('< held');
  });

  it('marks an operator on Anything', () => {
    expect(op('@anything')).toEqual('=== held');
  });

  it('marks none on values of one type', () => {
    expect(op('@one')).toEqual('<');
  });
});
