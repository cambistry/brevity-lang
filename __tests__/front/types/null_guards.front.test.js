import { compileTree } from '../helpers.js';

describe('null guards — what they allow', () => {
  it('a call through a param that may be null, unguarded, is an error', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
            @f = (t T | null) -> { x Integer = t.a(); return x }
    `)).toThrow("'t' may be null, so a call through it is guarded: 'if (t) { … }'");
  });

  it('so is one through a local', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
            @f = { t T | null = T(1); x Integer = t.a(); return x }
    `)).toThrow("'t' may be null, so a call through it is guarded: 'if (t) { … }'");
  });

  it('an if that does not exit narrows nothing after it', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
            @f = (t T | null) -> {
              if (not t) { y = 1 }
              x Integer = t.a()
              return x
            }
    `)).toThrow("'t' may be null, so a call through it is guarded: 'if (t) { … }'");
  });

  it('not still takes Booleans, or a value that may be null', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> { b Boolean = not n; return b }
    `)).toThrow("'not' takes Booleans: this operand is 'Integer'");
  });
});
