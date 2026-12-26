import { compileTree } from '../helpers.js';

describe('overload — compilation', () => {
  it('duplicate = on same name is a redefinition error', () => {
    expect(() => compileTree(`
      @calc = (a Integer) -> result: a
      @calc = (a Integer, b Integer) -> result: (a + b)
    `)).toThrow();
  });

  it('<< without prior = is an error', () => {
    expect(() => compileTree(`
      @calc << (a Integer) -> result: a
    `)).toThrow();
  });
});

describe('overload — lineal form — compilation', () => {
  it('lineal duplicate = on same name is a redefinition error', () => {
    expect(() => compileTree(`
      add = (
        a Integer
      ) -->
        return result: a
      end add

      add = (
        a Integer
        b Integer
      ) -->
        result Integer = a + b
        return result: result
      end add
    `)).toThrow();
  });
});

describe('overload — private functions — compilation', () => {
  it('private duplicate = is a redefinition error', () => {
    expect(() => compileTree(`
      fn = (a Integer) -> { a }
      fn = (a Integer, b Integer) -> { a + b }
      @test = { result Integer = fn(1); return :result }
    `)).toThrow();
  });
});

describe('overload — runtime', () => {
  const script = String.raw`
    \ overload — << append — runtime
    @calc = (a Integer) -> result: a
    @calc << (a Integer, b Integer) -> result: (a + b)
    @calc << (a Integer, b Integer, c Integer) -> result: (a + b + c)

    \ overload — lineal form — runtime
    add = (
      a Integer
    ) -->
      return result: a
    end add

    add << (
      a Integer
      b Integer
    ) -->
      result Integer = a + b
      return result: result
    end add

    \ overload — lambda — runtime
    @testLambdaAppend = () -->
      fn = (a Integer) -> { a * 2 }
      fn << (a Integer, b Integer) -> { a + b }
      r1 Integer = fn(5)
      r2 Integer = fn(3, 4)
      return result: (r1 + r2)
    end @testLambdaAppend

    \ overload — mixed forms — runtime
    @echo = (msg: Text) -> result: msg
    @echo << (msg: Integer) -> result: "number"

    @testText = () -->
      :result Text = @echo(msg: "hi")
      return :result
    end @testText

    @testNumber = () -->
      :result Text = @echo(msg: 42)
      return :result
    end @testNumber

    \ Function() — empty overload — runtime
    @calc5 = Function()
    @calc5 << (a Integer) -> result: a
    @calc5 << (a Integer, b Integer) -> result: (a + b)
    @calc5 << (a Integer, b Integer, c Integer) -> result: (a + b + c)

    \ Function() — empty overload called with no clauses
    @noop = Function()

    \ Function() — lambda empty overload — runtime
    @testAllAppend = () -->
      fn = Function()
      fn << (a Integer) -> { a * 2 }
      fn << (a Integer, b Integer) -> { a + b }
      r1 Integer = fn(5)
      r2 Integer = fn(3, 4)
      return result: (r1 + r2)
    end @testAllAppend

    \ Function() and () — a lambda empty overload's call, the reply
    @localEmpty = (k Integer) -> {
      f = Function()
      f << (n Integer) -> n + 1
      return f(k)
    }
    @localParens = (k Integer) -> {
      f = ()
      f << (n Integer) -> n + 1
      return f(k)
    }

    \ overload — arity dispatch
    @calc8 = (
      a Integer
    ) -->
      return (result: a)
    end @calc8

    @calc8 << (
      a Integer
      b Integer
    ) -->
      result Integer = a + b
      return (result: result)
    end @calc8

    @calc8 << (
      a Integer
      b Integer
      c Integer
    ) -->
      result Integer = a + b + c
      return (result: result)
    end @calc8

    \ overload — optional positional args fill gaps
    @add = (
      a Integer
      b Integer = 0
    ) -->
      result Integer = a + b
      return (result: result)
    end @add

    @add << (
      a Integer
      b Integer
      c Integer
    ) -->
      result Integer = a + b + c
      return (result: result)
    end @add

    \ overload — optional named args
    @greet = (
      name: Text
      greeting: Text = "hello"
    ) -->
      return result: (greeting + " " + name)
    end @greet

    @greet << (
      name: Text
      greeting: Text
      punctuation: Text
    ) -->
      return result: (greeting + " " + name + punctuation)
    end @greet

    \ overload — lambda with optional args
    @testBothProvided = () -->
      fn = (a Integer, b Integer = 10) -> { a + b }
      result Integer = fn(3, 5)
      return :result
    end @testBothProvided

    @testDefaultUsed = () -->
      fn = (a Integer, b Integer = 10) -> { a + b }
      result Integer = fn(3)
      return :result
    end @testDefaultUsed

    @testNamedDefault = () -->
      fn = (a: Integer, b: Integer = 99) -> { a + b }
      result Integer = fn(a: 1, b: 2)
      return :result
    end @testNamedDefault

    @testNamedDefaultOmitted = () -->
      fn = (a: Integer, b: Integer = 99) -> { a + b }
      result Integer = fn(a: 1)
      return :result
    end @testNamedDefaultOmitted

    \ overload — private lineal functions with defaults
    combine = (
      a Integer
      b=1000
    ) -->
      result Integer = a + b
      return result: result
    end combine

    \ overload — method called on a class actor
    T = (x Integer) -> *{
      @put = (n Integer) -> v: n
      @put << (s Text) -> v: 0
    }

    @viaInteger = {
      t = T(1)
      :v Integer = t.put(5)
      return :v
    }

    @viaText = {
      t = T(1)
      :v Integer = t.put("a")
      return :v
    }

    \ overload — handler a file calls on itself
    @put = (n Integer) -> v: n
    @put << (s Text) -> v: 0

    @viaInteger14 = {
      :v Integer = @put(5)
      return :v
    }

    @viaText14 = {
      :v Integer = @put("a")
      return :v
    }
  `;

  it('overload — method called on a class actor — an argument no clause takes is rejected', () => {
    expect(() => compileTree(script.replace('t.put("a")', 't.put(true)')))
      .toThrow(/'T.put\(\)' positional arg 1: 'Boolean' is not assignable/);
  });
});
