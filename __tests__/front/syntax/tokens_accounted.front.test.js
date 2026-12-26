import { compileTree } from '../helpers.js';

const box = (label) => `
  Box = *(
      seed Integer
  ) -->
    value *Integer = seed

    @get = () -->
      return value: value
    end @get
  end ${label}

  @go = () -> 1
`;

describe('input the parser dropped is an error', () => {
  it('`} : Type` after a public function body', () => {
    expect(() => compileTree('@f = (a Integer) -> { return a } : Integer\n')).toThrow("Expected a line break or ';' after a statement, got COLON");
  });

  it('`} as Type` after a public function body', () => {
    expect(() => compileTree('@f = (a Integer) -> { return a } as Integer\n')).toThrow("Expected a line break or ';' after a statement, got KEYWORD 'as'");
  });

  it('`as Type` on an `if` condition', () => {
    expect(() => compileTree('@f = (b Boolean) -> {\n  x = if b as Boolean { 1 } else { 2 }\n  return x\n}\n')).toThrow("An 'if' condition ends at a ')' closing a group that opens it, at a '{', or at the end of the line: 'if (cond) value'");
  });

  it('a stray token in a tuple', () => {
    expect(() => compileTree('@f = {\n  s = (1, +, 2)\n  return 1\n}\n')).toThrow("Unexpected token in expression: PLUS '+'");
  });

  it('`end Name` that names another class', () => {
    expect(() => compileTree(box('Bxo'))).toThrow("'end Bxo' doesn't close 'Box': write 'end Box'");
  });

  it('a cell\'s `as Type` that conflicts with its type', () => {
    expect(() => compileTree('C = () -> *{\n  k *Integer = 1 as Text\n  @get = () -> k\n}\n@go = () -> 1\n')).toThrow("Conflicting type declarations for 'k': 'Integer' vs 'Text'");
  });
});
