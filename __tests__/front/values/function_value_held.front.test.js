import { compileTree, functionIn, printContract } from '../helpers.js';

// A value of a function's type given to a slot of Anything is held as a function value, its address
// and its type, wherever it comes from: another actor's, a call's reply (src/slot_tags.js heldAsOf).
describe('a function value from a call, given to Anything', () => {
  it('is held as a function value', () => {
    const tree = compileTree(`
      A = actor {
        h = () : Integer -> { 5 }
        @give = { return &h }
      }
      idA = (a Anything) -> a
      @fromA = { return idA(A.give()) }
    `);
    expect(printContract(functionIn(tree, '@fromA').body[0].fields[0].expr).replace(/.*, args held /, '')).toEqual('as a function value () -> (Integer)');
  });
});
