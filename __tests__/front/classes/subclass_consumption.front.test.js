import { compileTree } from '../helpers.js';

describe('subclass consumption — method existence (sad path)', () => {
  it('P3: subclass-only method on superclass-typed value is rejected', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      @test = () -->
        u T = U(1, 2)
        :v = u.b()
        return result: v as Integer
      end @test
    `)).toThrow(/has no method 'b'/);
  });

  it('P8: calling a nonexistent method is rejected', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      @test = () -->
        t = T(1)
        :result = t.nonexistent()
        return :result as Integer
      end @test
    `)).toThrow(/has no method 'nonexistent'/);
  });

  it('error lists available methods on the declared type', () => {
    expect(() => compileTree(`
      T = (@x Integer) -> *{ @a = () -> v: x as Integer }
      @test = () -->
        t = T(1)
        :result = t.nope()
        return :result as Integer
      end @test
    `)).toThrow(/available: a, x/);
  });
});

describe('subclass consumption — assignability (sad path)', () => {
  it('P4: superclass passed where subclass expected is rejected', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      take = (u U) -> result: u.b() as Integer
      @test = () -->
        t = T(1)
        :result Integer = take(t)
        return :result as Integer
      end @test
    `)).toThrow(/'T' is not assignable to 'U'/);
  });

  it('P7: unrelated type passed where T expected is rejected', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }
      take = (t T) -> result: t.a() as Integer
      @test = () -->
        w = W(99)
        :result Integer = take(w)
        return :result as Integer
      end @test
    `)).toThrow(/'W' is not assignable to 'T'/);
  });

  it('P9: wrong primitive type at constructor is rejected', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      @test = () -->
        t = T("not-an-int")
        :result = t.a()
        return :result as Integer
      end @test
    `)).toThrow(/'Text' is not assignable to 'Integer'/);
  });

  it('wrong primitive at named constructor arg is rejected', () => {
    expect(() => compileTree(`
      T = (x: Integer) -> *{ @a = () -> v: x as Integer }
      @test = () -->
        t = T(x: "wrong")
        :result = t.a()
        return :result as Integer
      end @test
    `)).toThrow(/named arg 'x'.*'Text'.*'Integer'/);
  });
});

describe('subclass consumption — a typed local or cell', () => {
  it('a typed local refuses an instance of an unrelated class', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            @f = { t T = W(1); return 1 }
    `)).toThrow("Cannot bind 't T' to a value that is W: 'W' is not assignable to 'T'");
  });

  it('a typed local refuses a superclass instance where a subclass is declared', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            @f = { u U = T(1); return 1 }
    `)).toThrow("Cannot bind 'u U' to a value that is T: 'T' is not assignable to 'U'");
  });

  it('a typed local in a nested block is checked', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            @f = (n Integer) -> {
              if (n > 0) { t T = W(1); return 1 }
              return 2
            }
    `)).toThrow("Cannot bind 't T' to a value that is W: 'W' is not assignable to 'T'");
  });

  it('a typed cell refuses an instance of an unrelated class', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            @f = { c *T = W(1); return 1 }
    `)).toThrow("Cannot bind 'c *T' to a value that is W: 'W' is not assignable to 'T'");
  });

  it('a write to a typed cell refuses an instance of an unrelated class', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            @f = { c *T = U(1, 2); *c <- W(1); return 1 }
    `)).toThrow("Cannot set 'c *T' to a value that is W: 'W' is not assignable to 'T'");
  });

  it('a state cell refuses an instance of an unrelated class', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            held *T = W(1)
            @f = () -> 1
    `)).toThrow("Cannot bind 'held *T' to a value that is W: 'W' is not assignable to 'T'");
  });

  it('a write to a state cell refuses an instance of an unrelated class', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            held = *T(1)
            @f! = { *held <- W(1) }
    `)).toThrow("Cannot set 'held *T' to a value that is W: 'W' is not assignable to 'T'");
  });
});

describe('subclass consumption — constructor shape (sad path)', () => {
  it('P10: missing required param, the one passed to super, is rejected', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      @test = () -->
        u = U(y: 2)
        :v = u.a()
        return result: v as Integer
      end @test
    `)).toThrow(/doesn't match any constructor clause/);
  });

  it('missing required own positional param is rejected', () => {
    expect(() => compileTree(`
      T = (x Integer, y Integer) -> *{ @a = () -> v: x as Integer }
      @test = () -->
        t = T(1)
        :result = t.a()
        return :result as Integer
      end @test
    `)).toThrow(/doesn't match any constructor clause/);
  });

  it('unexpected named arg is rejected', () => {
    expect(() => compileTree(`
      T = (x: Integer) -> *{ @a = () -> v: x as Integer }
      @test = () -->
        t = T(x: 1, unexpected: 99)
        :result = t.a()
        return :result as Integer
      end @test
    `)).toThrow(/doesn't match any constructor clause/);
  });

  it('excess positional args are rejected', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      @test = () -->
        t = T(1, 2, 3)
        :result = t.a()
        return :result as Integer
      end @test
    `)).toThrow(/doesn't match any constructor clause/);
  });
});

describe('subclass consumption — method arg-type (sad path)', () => {
  it('method called with wrong primitive arg is rejected', () => {
    expect(() => compileTree(`
      T = () -> *{ @take = (n Integer) -> v: n as Integer }
      @test = () -->
        t = T()
        :result Integer = t.take("wrong")
        return :result as Integer
      end @test
    `)).toThrow(/'Text' is not assignable to 'Integer'/);
  });
});
