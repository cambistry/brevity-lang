import { compileTree } from '../helpers.js';

describe('function params — `:name` rejected, trailing colon accepted', () => {
  it('(:a) ->  is a parse error', () => {
    expect(() => compileTree('f = (:a) -> a\n')).toThrow("Expected RPAREN, got SIGIL 'a'");
  });

  it('(:a Integer) ->  is a parse error', () => {
    expect(() => compileTree('f = (:a Integer) -> a\n')).toThrow("Expected RPAREN, got SIGIL 'a'");
  });

  it('a constructor param', () => {
    expect(() => compileTree('C = (:a Integer) -> *{ @x = () -> a }\n@go = () -> 1\n')).toThrow("Expected RPAREN, got SIGIL 'a'");
  });

  it('a constructor ref param', () => {
    expect(() => compileTree('C = (:a *Integer) -> *{ @x = () -> a }\n@go = () -> 1\n')).toThrow("Expected RPAREN, got SIGIL 'a'");
  });

  it('(:a, :b) ->  prefix sigil fails', () => {
    expect(() => compileTree('f = (:a, :b) -> a + b\n')).toThrow();
  });

  it('(a, :b) ->  prefix sigil fails', () => {
    expect(() => compileTree('f = (a Integer, :b) -> a + b\n')).toThrow();
  });
});

// An expression default runs in the callee once the other params are bound
// (notes/param-default-expressions-2026-11-10.md).
describe('function params — expression defaults', () => {
  it('a default whose type can\'t be inferred needs it written', () => {
    expect(() => compileTree('@f = (a Integer, b = a.x) -> { a }')).toThrow("Param 'b': its default's type can't be inferred — write 'b Type = …'");
  });
});
