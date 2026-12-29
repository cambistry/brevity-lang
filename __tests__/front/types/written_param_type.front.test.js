import { compileTree, functionIn, printContract } from '../helpers.js';

// A written type is the slot's type, whatever it's given (notes/every-name-is-typed-2026-12-08.md):
// a param written `Actor` stays an Actor given a Box, and a call on it is sent by the shape it's
// coerced to (notes/a-send-needs-a-shape-2026-12-29.md).
describe('a param of a written type', () => {
  const tree = compileTree(`
    Box = (n Integer) -> *{ @who = { return n } }
    @pass = {
      bs = [Box(1), Box(2)]
      return List.map(bs, (b Actor) -> (b as Box).who())
    }
    @untyped = {
      bs = [Box(1), Box(2)]
      return List.map(bs, (b) -> b.who())
    }
  `);
  const lambda = (name) => functionIn(tree, name).body.at(-1).fields[0].expr.fn;

  it('stays as written, given an instance of a class', () => {
    expect(printContract(lambda('@pass').params[0].declares)).toEqual('b Actor, byParam, lambdaParam');
  });

  it('an untyped one takes the type it is given', () => {
    expect(printContract(lambda('@untyped').params[0].declares)).toEqual('b Box, byParam, lambdaParam');
  });
});
