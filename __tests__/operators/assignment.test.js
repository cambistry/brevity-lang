import { expectBehavior, compileSource } from '../helpers.js';

describe('assignment', () => {
  let script = `
    @typedAssign = () -->
      result Integer = if true {
        x Integer = 42
      } else {
        0
      }
      return :result
    end @typedAssign

    @untypedAssign = () -->
      result Integer = if true {
        x Integer
        x = 42 as Integer
      } else {
        0
      }
      return :result
    end @untypedAssign

    @plainLocal = () -->
      x = 40
      result Integer = x + 2
      return :result
    end @plainLocal
    `;

  it('plain local var used in expression before reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'plainLocal', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('typed assign as last block statement evaluates to assigned value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedAssign', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('untyped assign as last block statement evaluates to assigned value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'untypedAssign', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });
});

// A List where a scalar is typed is refused as any other value of the wrong type is: a list
// literal (its type, `List[Text]`) or a List held in a name, bound to a local, passed to a
// param or given to a type's field.
describe('a List where a scalar is typed — compile errors', () => {
  it('a list literal bound to a scalar local', () => {
    expect(() => compileSource(`
      @f = { x Text = ["k"]; return x }
    `)).toThrow("Cannot bind 'x Text' to a value that is List[Text]");
  });

  it('a List held in a name, bound to a scalar local', () => {
    expect(() => compileSource(`
      @f = { xs List[Integer] = [1, 2]; x Integer = xs; return x }
    `)).toThrow("Cannot bind 'x Integer' to a value that is List[Integer]");
  });

  it('a list literal passed to a scalar param', () => {
    expect(() => compileSource(`
      h = (x Text) -> x
      @f = { y Text = h(["k"]); return y }
    `)).toThrow("'h()' positional arg 1: 'List[Text]' is not assignable to 'Text'");
  });

  it('a list literal given to a named field', () => {
    expect(() => compileSource(`
      type P(x: Text)
      @f = { p P = P(x: ["k"]); return 1 }
    `)).toThrow("Type construction 'P(...)' named arg 'x': 'List[Text]' is not assignable to 'Text'");
  });

  it('a list literal given to a positional field', () => {
    expect(() => compileSource(`
      type Q(Text)
      @f = { q Q = Q(["k"]); return 1 }
    `)).toThrow("Type construction 'Q(...)' positional arg 1: 'List[Text]' is not assignable to 'Text'");
  });
});
