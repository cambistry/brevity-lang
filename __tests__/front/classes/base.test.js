import { compileTree } from '../helpers.js';

describe('base — errors', () => {
  it('two parents defining the name need base[T]', () => {
    expect(() => compileTree(`
      A = () -> *{ h = () -> 1 }
      B = () -> *{ h = () -> 2 }
      C = A ^ B ^ *{ @x = { return base::h() } }
    `)).toThrow("'base::h' in 'C' is ambiguous: 'A' and 'B' both define 'h' — write 'base[A]::h()' or 'base[B]::h()'");
  });

  it('base[S] names a direct parent only', () => {
    expect(() => compileTree(`
      T = () -> *{
        h = () -> 1
        @a = { return 1 }
        #c = () -> 2
      }

            U = T ^ *{}
            V = U ^ *{ @x = { return base[T]::h() } }
    `)).toThrow("'base[T]::h' in 'V': 'T' isn't a direct parent of 'V' — only a direct parent's layer can be named for now");
  });

  it('base is not a value', () => {
    expect(() => compileTree(`
      T = () -> *{
        h = () -> 1
        @a = { return 1 }
        #c = () -> 2
      }

            U = T ^ *{ @x = { s = base; return 1 } }
    `)).toThrow("'base' names the parent layer, which isn't a value");
  });

  it('a name no parent defines', () => {
    expect(() => compileTree(`
      T = () -> *{
        h = () -> 1
        @a = { return 1 }
        #c = () -> 2
      }

            U = T ^ *{ @x = { return base::g() } }
    `)).toThrow("'base::g' in 'U': 'T' has no protected 'g'");
  });

  it('base in a class with no parent', () => {
    expect(() => compileTree(`
      T = () -> *{ @x = { return base::h() } }
    `)).toThrow("'base::h' in 'T': 'base' names a parent layer, and 'T' has no parent");
  });
});

describe('base — reserved', () => {
  // Declaring it is the keyword error (__tests__/syntax/keyword_names.test.js).
  it('a typed local named base', () => {
    expect(() => compileTree('@f = {\n  base Integer = 1\n  return 1\n}\n')).toThrow(/^'base' is reserved: it names the parent layer, so it can't be declared or set \(line 2\)$/);
  });

  it('setting base', () => {
    expect(() => compileTree('n *Integer = 1\n@f! = { base <- 2 }\n')).toThrow(/^'base' is reserved: it names the parent layer, so it can't be declared or set \(line 2\)$/);
  });

  it('a use binding named base', () => {
    expect(() => compileTree('use base = "./x" as { n () -> (Integer) }\n@f = () -> 1\n')).toThrow(/^'base' is reserved: it names the parent layer, so it can't be declared or set \(line 1\)$/);
  });
});

describe('super — reserved: not a receiver, not settable', () => {
  it('super.x', () => {
    expect(() => compileTree(`
      T = () -> *{
        h = () -> 1
        @a = { return 1 }
      }
      U = T ^ *{ @x = () -> super.a() }
    `)).toThrow("Unexpected token in expression: DOT");
  });

  it('super::x', () => {
    expect(() => compileTree(`
      T = () -> *{
        h = () -> 1
        @a = { return 1 }
      }
      U = T ^ *{ @x = () -> super::h() }
    `)).toThrow("Unexpected token in expression: DCOLON");
  });

  it('super = …', () => {
    expect(() => compileTree(`
      T = () -> *{
        h = () -> 1
        @a = { return 1 }
      }
      U = T ^ *{ super = 1 }
    `)).toThrow("'super' is a keyword and can't name a cell");
  });
});
