import { extract } from '../../index.js';

// \`T?\` is \`T | null\`, wherever a type is written; \`?\` binds to the type, tighter than \`*\`.
describe('T? — the same type as T | null', () => {
  it('in a cell, a list, a union and a type argument', () => {
    expect(extract('c *Text? = null\n').ast.actors[0].stateVarDecls[0].typeNameEnc).toEqual(extract('c *Text | null = null\n').ast.actors[0].stateVarDecls[0].typeNameEnc);
    expect(extract('c *List[Text]? = null\n').ast.actors[0].stateVarDecls[0].typeNameEnc).toEqual(extract('c *List[Text] | null = null\n').ast.actors[0].stateVarDecls[0].typeNameEnc);
    expect(extract('c *List[Text?] = []\n').ast.actors[0].stateVarDecls[0].typeNameEnc).toEqual(extract('c *List[Text | null] = []\n').ast.actors[0].stateVarDecls[0].typeNameEnc);
    expect(extract('c *Text? | Integer = 1\n').ast.actors[0].stateVarDecls[0].typeNameEnc).toEqual(extract('c *Text | null | Integer = 1\n').ast.actors[0].stateVarDecls[0].typeNameEnc);
  });
});
