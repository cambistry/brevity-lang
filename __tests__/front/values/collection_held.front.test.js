import { compileTree, functionIn, printContract } from '../helpers.js';

// A List or Map literal bound to a slot whose values are Anything: each element, each entry's key
// and value, held as what it is, as an arg is (src/slot_tags.js elementsHeld, entriesHeld).
describe('a literal of Anything values', () => {
  const tree = compileTree(`
    @m = {
      m Map[Text, Anything] = { "a" => (x Integer) : Integer -> x, "b" => 1 }
      return m
    }
    @l = {
      l List[Anything] = [(x Integer) : Integer -> x, 2]
      return l
    }
    @typed = {
      l List[Integer] = [1, 2]
      return l
    }
  `);
  const literal = (name) => printContract(functionIn(tree, name).body[0].value);

  it('holds a function value in a Map as one', () => {
    expect(literal('@m')).toEqual('{ … }, entries held - => as a function value (Integer) -> (Integer), - => -');
  });

  it('holds a function value in a List as one', () => {
    expect(literal('@l')).toEqual('[…], elements held as a function value (Integer) -> (Integer), -');
  });

  it('holds nothing where the type says each value', () => {
    expect(literal('@typed')).toEqual('[…]');
  });
});
