import { compileTree } from '../helpers.js';

describe('type coercion — runtime', () => {
  describe('a tuple', () => {
    it('as — values in this file — an untyped bind of a named reply is refused', () => {
      expect(() => compileTree(`
        oneNamed = { return a: 1 }
        @soleNamed = {
          x = oneNamed()
          return r: x
        }
      `)).toThrow("'x' needs a type: nothing gives its value one. Write it: 'x T = …'");
    });

    it('as — values in this file — an untyped bind of two positionals is refused', () => {
      expect(() => compileTree(`
        twoValues = { return 1, 2 }
        @soleOfTwo = {
          x = twoValues()
          return r: x
        }
      `)).toThrow("'twoValues()' replies 2 values, and a bind takes one (line 4). Take them apart: 'a, b = …', or hold them: '...x = …'");
    });

    it('as — values in this file — an untyped bind of three positionals is refused by their count', () => {
      expect(() => compileTree(`
        threeValues = () -> (1, 2, 3)
        @soleOfThree = {
          x = threeValues()
          return r: x
        }
      `)).toThrow("'threeValues()' replies 3 values, and a bind takes one (line 4). Take them apart: 'a, b, c = …', or hold them: '...x = …'");
    });

    it('as — values in this file — an untyped bind of a varying count takes the first, written', () => {
      expect(() => compileTree(`
        vary = (n Integer) -> {
          if n == 0 { return 1 }
          return 1, 2
        }
        @soleOfVary = (n Integer) -> {
          x = vary(n)
          return r: x
        }
      `)).toThrow("'vary()' replies 1 or 2 values, and a bind takes one (line 7). Take the first: 'a, ... = …', or hold them: '...x = …'");
    });

    it('as — values in this file — as a shape binds no reply of two positionals', () => {
      expect(() => compileTree(`
        twoValues = { return 1, 2 }
        @whole = {
          x = twoValues() as (Integer, Integer)
          return ...x
        }
      `)).toThrow("a bind takes one value, and 'as' a tuple shape makes no several values one");
    });

    it('as — values in this file — as a shape binds no named reply', () => {
      expect(() => compileTree(`
        oneNamed = { return a: 1 }
        @named = {
          x = oneNamed() as (a: Integer)
          return r: x
        }
      `)).toThrow("a bind takes one value, and 'as' a tuple shape makes no several values one");
    });
  });
});

describe('type coercion — compile errors when the document lacks the as type', () => {
  it('service ref, declared in the header', () => {
    expect(() => compileTree(`
      use Counter = "/services/counter" as {
        get () -> (count: Integer)
      }
      @readInt = () -->
        n Integer = Counter
        return n as Integer
      end @readInt
    `)).toThrow();
  });

  it('class ref, declared in the header', () => {
    expect(() => compileTree(`
      use Service = "./service" as () -> *{
        ping. () => .
      }
      @asInt = () -->
        n Integer = Service()
        return n as Integer
      end @asInt
    `)).toThrow();
  });

  it('service ref, through options.remotes', () => {
    expect(() => compileTree(`
      use Counter = "/services/counter"
      @readInt = () -->
        n Integer = Counter
        return n as Integer
      end @readInt
    `, { remotes: [{ path: '/services/counter', service: { public: { get: ['=f', { re: { count: 'Integer' }, writes: false }] } } }] })).toThrow();
  });

  it('class ref, through options.remotes', () => {
    expect(() => compileTree(`
      use Service = "./service"
      @asInt = () -->
        n Integer = Service()
        return n as Integer
      end @asInt
    `, { remotes: [{ path: './service', params: '()', service: { public: { 'ping.': ['=f', { writes: true }] } } }] })).toThrow();
  });
});

describe('as — provably wrong is a compile error', () => {
  it('"x" as Integer', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = {
      return "x" as Integer
      }
    `)).toThrow('Cannot render Text as Integer');
  });

  it('"42" as Integer', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = {
      return "42" as Integer
      }
    `)).toThrow('Cannot render Text as Integer');
  });

  it('42 as Text', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = {
      return 42 as Text
      }
    `)).toThrow('Cannot render Integer as Text');
  });

  it('1.5 as Integer', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = {
      return 1.5 as Integer
      }
    `)).toThrow('Cannot render Decimal as Integer');
  });

  it('null as Integer', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = {
      x = null as Integer
      return r: x
      }
    `)).toThrow('Cannot render null as Integer');
  });

  it('true as Text', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = {
      return true as Text
      }
    `)).toThrow('Cannot render Boolean as Text');
  });

  it('bound first', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = {
      x = "x" as Integer
      return x
      }
    `)).toThrow('Cannot render Text as Integer');
  });

  it('"x" as a Type', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = {
      return "x" as Point
      }
    `)).toThrow('Cannot render Text as Point');
  });

  it('a Type as a scalar it neither presents itself as nor holds first', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      @go = {
        p Point = Point(x: 1, y: 2)
        return p as Text
      }
    `)).toThrow("'p as Text' reads a Point as a Text, and 'Point' presents itself as nothing: its fields are read from its spread, '… = ...p'");
  });

  it('a path as a constructor profile', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      Thing = "./thing" as (a: Integer) -> *{ get () -> (Integer) }
      @go = () -> 1
    `)).toThrow("Cannot render Text as an actor — no such rendering, so this 'as' can only fail");
  });

  it('a number as an interface', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      Thing = 5 as { get () -> (Integer) }
      @go = () -> 1
    `)).toThrow("Cannot render Integer as an actor — no such rendering, so this 'as' can only fail");
  });

  it('a list as an interface', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      Thing = [1] as { get () -> (Integer) }
      @go = () -> 1
    `)).toThrow("Cannot render List[Integer] as an actor — no such rendering, so this 'as' can only fail");
  });

  it('a Type as an interface', () => {
    expect(() => compileTree(`
      term Point(x: Integer, y: Integer)
      Thing = Point(x: 1, y: 2) as { get () -> (Integer) }
      @go = () -> 1
    `)).toThrow("Cannot render Point as an actor — no such rendering, so this 'as' can only fail");
  });
});
