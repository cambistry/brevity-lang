import { compileTree } from '../helpers.js';

describe('wrapped child — construction fails when method missing', () => {
  it('positional * — missing method', () => {
    expect(() => compileTree(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (inner *) -> *{
        @try = {
          :result Integer = inner.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('attached star* — missing method', () => {
    expect(() => compileTree(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (inner*) -> *{
        @try = {
          :result Integer = inner.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('keyed * — missing method', () => {
    expect(() => compileTree(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (name: *) -> *{
        @try = {
          :result Integer = name.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(name: a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('keyed alias * — missing method', () => {
    expect(() => compileTree(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (child: s *) -> *{
        @try = {
          :result Integer = s.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('keyed sugared alias* — missing method', () => {
    expect(() => compileTree(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (child: s *) -> *{
        @try = {
          :result Integer = s.not_a_meth()
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).toThrow(/not_a_meth/);
  });

  it('multiple missing methods reported', () => {
    expect(() => compileTree(`
      A = () -> *{
        @meth = () -> result: 1
      }

      B = (inner *) -> *{
        @try = {
          :x Integer = inner.foo()
          :y Integer = inner.bar()
          return result: (x + y)
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/foo|bar/);
  });

  it('some methods present, one missing — still fails', () => {
    expect(() => compileTree(`
      A = () -> *{
        @meth = () -> result: 1
        @other = () -> result: 2
      }

      B = (inner *) -> *{
        @try = {
          :x Integer = inner.meth()
          :y Integer = inner.missing()
          return result: (x + y)
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/missing/);
  });
});

describe('wrapped child — arg type mismatch at construction', () => {
  it('string literal passed where Integer expected', () => {
    expect(() => compileTree(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (inner *) -> *{
        @do = {
          :result Integer = inner.add(y: "ten")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('integer literal passed where Text expected', () => {
    expect(() => compileTree(`
      A = () -> *{
        @greet = (name: Text) -> result: name
      }

      B = (inner *) -> *{
        @do = {
          :result Text = inner.greet(name: 42)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/type/i);
  });

  it('boolean literal passed where Integer expected', () => {
    expect(() => compileTree(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (inner *) -> *{
        @do = {
          :result Integer = inner.add(y: true)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('typed variable with wrong type', () => {
    expect(() => compileTree(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (inner *) -> *{
        @do = (s: Text) -> {
          :result Integer = inner.add(y: s)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('multiple args — one mismatched', () => {
    expect(() => compileTree(`
      A = () -> *{
        @calc = (x: Integer, y: Integer) -> result: (x + y)
      }

      B = (inner *) -> *{
        @do = {
          :result Integer = inner.calc(x: 1, y: "two")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('keyed * — type mismatch', () => {
    expect(() => compileTree(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (child: *) -> *{
        @do = {
          :result Integer = child.add(y: "ten")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('alias * — type mismatch', () => {
    expect(() => compileTree(`
      A = () -> *{
        @add = (y: Integer) -> result: (y + 1)
      }

      B = (child: s *) -> *{
        @do = {
          :result Integer = s.add(y: "ten")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(child: a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });
});

describe('inline constraint — construction fails when constraint not met', () => {
  it('method missing from passed actor', () => {
    expect(() => compileTree(`
      A = () -> *{
        @other = () -> result: 1
      }

      B = (inner { @get (key: Text) -> (result: Text) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/@get/);
  });

  it('param type mismatch in constraint', () => {
    expect(() => compileTree(`
      A = () -> *{
        @get = (key: Integer) -> result: 1
      }

      B = (inner { @get (key: Text) -> (result: Text) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/type/i);
  });

  it('return type mismatch in constraint', () => {
    expect(() => compileTree(`
      A = () -> *{
        @get = (key: Text) -> result: 1 as Integer
      }

      B = (inner { @get (key: Text) -> (result: Text) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/type/i);
  });

  it('one of multiple methods missing', () => {
    expect(() => compileTree(`
      A = () -> *{
        @get = (key: Text) -> result: key
      }

      B = (inner { @get (key: Text) -> (result: Text), @set (key: Text, val: Text) -> (ok: Integer) }) -> *{
        @fetch = (query: Text) -> {
          :result Text = inner.get(key: query)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/@set/);
  });
});

describe('inline constraint — multi-line form', () => {
  it('multi-line constraint validates at construction', () => {
    expect(() => compileTree(`
      A = () -> *{
        @fetch = (id: Integer) -> result: 1
      }

      B = (inner {
        @fetch (id: Integer) -> (result: Integer)
        @query (q: Text) -> (result: Text)
      }) -> *{
        @do = (q: Text) -> {
          :result Text = inner.query(q: q)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return "x"
      end @test
    `)).toThrow(/@query/);
  });
});

describe('service coercion — compilation', () => {
  it('direct call on inner without cast still validates', () => {
    expect(() => compileTree(`
      A = () -> *{
        @other = () -> result: 1
      }

      B = (inner *) -> *{
        cast = inner as { @do (x: Integer) -> (result: Integer) }
        @action = (x: Integer) -> {
          :result Integer = inner.missing(x: x)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/missing/);
  });

  it('cast constraint rejects wrong arg type', () => {
    expect(() => compileTree(`
      A = () -> *{
        @handle = (x: Integer) -> result: (x + 1)
      }

      B = (inner *) -> *{
        narrow = inner as { @handle (x: Integer) -> (result: Integer) }
        @go = {
          :result Integer = narrow.handle(x: "hello")
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });

  it('cast constraint rejects wrong arg type from typed variable', () => {
    expect(() => compileTree(`
      A = () -> *{
        @handle = (x: Integer) -> result: (x + 1)
      }

      B = (inner *) -> *{
        narrow = inner as { @handle (x: Integer) -> (result: Integer) }
        @go = (s: Text) -> {
          :result Integer = narrow.handle(x: s)
          return :result
        }
      }

      @test = () -->
        a = A()
        b = B(a)
        return 1
      end @test
    `)).toThrow(/type/i);
  });
});
