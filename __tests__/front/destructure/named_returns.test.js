import { compileTree } from '../helpers.js';

describe('named destructure — rejected when the callee returns no such name', () => {
  it('file-level function with a positional result', () => {
    expect(() => compileTree(`
      double = (n Integer) -> { n * 2 }
      @test = { :result Integer = double(21); return :result }
    `)).toThrow(/Cannot destructure 'result' from 'double\(\)'.*write 'result Integer = double\(\)'/);
  });

  it('post-colon form (same as the colon prefix)', () => {
    expect(() => compileTree(`
      Box = (v Integer) -> *{ @get = () -> r: v }
      @h = { b = Box(1); x: Integer = b.get(); return result: x }
    `)).toThrow(/Cannot destructure 'x' from 'b.get\(\)'/);
  });

  it('a tuple among several returned values carries no names', () => {
    expect(() => compileTree(`
      f = (n Integer) -> { ...r = (x: n); return r, 7 }
      @test = { :x Integer = f(1); return result: x }
    `)).toThrow(/Cannot destructure 'x' from 'f\(\)'/);
  });

  it('key form', () => {
    expect(() => compileTree(`
      double = (n Integer) -> { return n * 2 }
      @test = { result: r Integer = double(21); return result: r }
    `)).toThrow(/Cannot destructure 'result'/);
  });

  it('a different named field', () => {
    expect(() => compileTree(`
      f = (n Integer) -> { return value: n }
      @test = { :result Integer = f(1); return :result }
    `)).toThrow(/Cannot destructure 'result'/);
  });

  it('class method with a positional result', () => {
    expect(() => compileTree(`
      C = () -> *{
        news *List = []
        @news = { news }
      }
      @run = { a = C(); :a1 List = a.news(); return :a1 }
    `)).toThrow(/Cannot destructure 'a1' from 'a.news\(\)'/);
  });
});

describe('positional bind — rejected when the callee returns only named fields', () => {
  it('file-level function', () => {
    expect(() => compileTree(`
      f = (n Integer) -> { return value: n }
      @run = { value Integer = f(7); return a1: value }
    `)).toThrow(/Cannot bind 'value' to 'f\(\)' — it returns only named fields \(value\); destructure instead: ':value Integer = f\(\)'/);
  });

  it('class method', () => {
    expect(() => compileTree(`
      C = () -> *{ @get = () -> value: 7 }
      @run = { a = C(); value Integer = a.get(); return a1: value }
    `)).toThrow(/Cannot bind 'value' to 'a.get\(\)'/);
  });

  it('class method on a typed construction, different local name', () => {
    expect(() => compileTree(`
      C = () -> *{ @get = () -> value: 7 }
      @run = { a C = C(); v Integer = a.get(); return a1: v }
    `)).toThrow(/destructure instead: 'value: v Integer = a.get\(\)'/);
  });
});

// An inherited method is checked against the ancestor that declares it, using
// that ancestor's own state/param types.
describe('return shape — inherited methods', () => {
  it('positional bind of an inherited named-only result is rejected', () => {
    expect(() => compileTree(`
      Base = () -> *{ @get = () -> value: 1 }
      Box = Base ^ *{}
      @run = { b = Box(); n Integer = b.get(); return a1: n }
    `)).toThrow(/Cannot bind 'n' to 'b.get\(\)' — it returns only named fields \(value\)/);
  });

  it('named destructure of an inherited positional result is rejected', () => {
    expect(() => compileTree(`
      Base = () -> *{ @seven = { 7 } }
      Box = Base ^ *{}
      @run = { b = Box(); :x Integer = b.seven(); return a1: x }
    `)).toThrow(/Cannot destructure 'x' from 'b.seven\(\)'/);
  });

  it('a grandparent method is checked', () => {
    expect(() => compileTree(`
      A = () -> *{ @get = () -> value: 1 }
      B = A ^ *{}
      C = B ^ *{}
      @run = { c = C(); n Integer = c.get(); return a1: n }
    `)).toThrow(/returns only named fields \(value\)/);
  });

  it('with two parents, the later one wins', () => {
    expect(() => compileTree(`
      A = () -> *{ @get = () -> value: 1 }
      B = () -> *{ @get = { 2 } }
      C = A ^ B ^ *{}
      @run = { c = C(); :n Integer = c.get(); return a1: n }
    `)).toThrow(/Cannot destructure 'n'/);
  });

  it("uses the declaring class's state types", () => {
    // `v` is Integer state on Base, so `-> v` is a known positional; Box has
    // no `v` of its own.
    expect(() => compileTree(`
      Base = () -> *{
        v Integer = 3
        @get = () -> v
      }
      Box = Base ^ *{}
      @run = { b = Box(); :x Integer = b.get(); return a1: x }
    `)).toThrow(/Cannot destructure 'x' from 'b.get\(\)'/);
  });

  describe('manifest classes', () => {
    const shapes = {
      ':Base': {
        public: { $new: [{ re: [':Base'], writes: false }] },
        instance: {
          public: {
            get: [{ re: [{ value: 'Integer' }], writes: false }],
            size: [{ re: ['Integer'], writes: false }],
          },
        },
      },
      ':Box': {
        extends: [':Base'],
        public: { $new: [{ re: [':Box'], writes: false }] },
        instance: {
          public: {
            get: [{ re: [{ value: 'Integer' }], writes: false }],
            size: [{ re: ['Integer'], writes: false }],
          },
        },
      },
    };

    it('inherited named-only result: positional bind rejected', () => {
      expect(() => compileTree(`
        use Shapes::Box
        @run = { b = Box(); n Integer = b.get(); return a1: n }
      `, { remotes: [{ path: 'Shapes', service: shapes }] }))
        .toThrow(/returns only named fields \(value\)/);
    });

    it('inherited named result: wrong name rejected', () => {
      expect(() => compileTree(`
        use Shapes::Box
        @run = { b = Box(); :wrong Integer = b.get(); return a1: wrong }
      `, { remotes: [{ path: 'Shapes', service: shapes }] }))
        .toThrow(/Cannot destructure 'wrong'/);
    });
  });
});
