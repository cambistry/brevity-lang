import { compileTree } from '../helpers.js';

describe('if — compile errors', () => {
  const rebindError = /cannot re-bind 'r'/i;

  it('a condition of a type neither Boolean nor one that may be null', () => {
    expect(() => compileTree(`
      @test = { result Integer = if (0) 1 else 99; return :result }
    `)).toThrow("A condition takes a Boolean, or a value that may be null: '0' is 'Integer'");
  });

  it('plain assignment to outer-scope variable inside block → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        x Integer = 0
        result Integer = if true {
          x = 1
        } else {
          x
        }
        return :result
      end @test
    `)).toThrow(/re-bind.*'x'|'x'.*re-bind|cannot re-bind/i);
  });

  it('untyped bind on an outer name in a statement if → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        r = 5
        if c {
          r = 2
          return r
        }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('in an else branch → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        r = 5
        if c { return r } else { r = 2 }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('in an else-if branch → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        r = 5
        if c { return r } else if true { r = 2 }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('on a value from a call → compile error', () => {
    expect(() => compileTree(`
      f = { return 1 }
      @test = (c Boolean) -> {
        r = f()
        if c { r = 2 }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('on a param → compile error', () => {
    expect(() => compileTree(`
      @test = (r Integer) -> {
        if true { r = 2 }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('on a name from an enclosing branch → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        if c {
          r = 1
          if c { r = 2 }
        }
        return 0
      }
    `)).toThrow(rebindError);
  });

  it('in a branch inside a loop → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        r = 5
        repeat while c {
          if c { r = 2 }
        }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('in a catch block → compile error', () => {
    expect(() => compileTree(`
      @test = {
        r = 5
        catch #done {
          r = 2
        }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('by destructuring → compile error', () => {
    expect(() => compileTree(`
      f = { return 1, 2 }
      @test = (c Boolean) -> {
        r = 5
        if c {
          (r, s) = f()
        }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('in a branch of a function → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        r = 5
        f = (d Boolean) -> {
          if d { r = 2 }
          return 0
        }
        return f(c)
      }
    `)).toThrow(rebindError);
  });

  it('a typed bind on an outer name → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        r = 5
        if c {
          r Integer = 2
          return r
        }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('a typed destructure on an outer name → compile error', () => {
    expect(() => compileTree(`
      f = { return 1, 2 }
      @test = (c Boolean) -> {
        r = 5
        if c {
          (r Integer, s Integer) = f()
        }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('a cell declared in a block on an outer name → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        r = 5
        if c {
          r *Integer = 2
        }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('a typed bind in a loop body → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        r Integer = 5
        repeat while c {
          r Integer = 2
          return r
        }
        return r
      }
    `)).toThrow(rebindError);
  });

  it('a name bound after the block → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        if c {
          r = 2
          return r
        }
        r = 5
        return r
      }
    `)).toThrow(rebindError);
  });

  it('a name bound after the block with a type → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        if c { r Integer = 2 }
        r Integer = 5
        return r
      }
    `)).toThrow(rebindError);
  });

  it('a local of an assigned function on an outer name → compile error', () => {
    expect(() => compileTree(`
      @test = {
        r = 5
        f = {
          r = 2
          return r
        }
        return f()
      }
    `)).toThrow(rebindError);
  });

  it('a local of a function on a name bound after it → compile error', () => {
    expect(() => compileTree(`
      @test = {
        f = (a Integer) -> {
          r = a + 1
          return :r
        }
        :r = f(5)
        return :r
      }
    `)).toThrow(rebindError);
  });

  it('a local of an inline function on an outer name → compile error', () => {
    expect(() => compileTree(`
      @test = {
        r = 5
        return run({
          r = 2
          return r
        })
      }
      run = (f Function) -> { return f() }
    `)).toThrow(rebindError);
  });

  it('a local of a handler on a name from the file → compile error', () => {
    expect(() => compileTree(`
      r = 5
      @test = {
        r = 2
        return r
      }
    `)).toThrow(rebindError);
  });

  it('a block in a function binding that function\'s param → compile error', () => {
    expect(() => compileTree(`
      @test = (c Boolean) -> {
        f = (r Integer) -> {
          if c { r = 2 }
          return r
        }
        return f(1)
      }
    `)).toThrow(rebindError);
  });

  it('setting a param named like a cell → compile error', () => {
    expect(() => compileTree(`
      r *Integer = 1
      @test = (r Integer) -> {
        r <- 2
        return r
      }
    `)).toThrow(/cannot set 'r'/i);
  });

  it('if without else assigned to non-nullable type → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        result Integer = if (true) 42 as Integer
        return :result
      end @test
    `)).toThrow(/if without else can return null/i);
  });

  it('mismatched branch types → compile error', () => {
    expect(() => compileTree(`
      @test = () -->
        result Integer = if (true) 1 as Integer else "text" as Text
        return :result
      end @test
    `)).toThrow(/branch type mismatch/i);
  });
});

// An `if`'s condition ends at a `)` closing a group that opens it, at a `{`, or at the
// end of the line. Nothing else ends it.
describe('if — where the condition ends', () => {
  const parenRule = "An 'if' condition ends at a ')' closing a group that opens it, at a '{', or at the end of the line: 'if (cond) value'";

  it('a value on the same line doesn\'t end it', () => {
    expect(() => compileTree(`
      @f = (row Integer, last Integer) -> {
        x Integer = if row == last 0 else row + 1
        return x
      }
    `)).toThrow(parenRule);
  });

  it('`return` doesn\'t end it', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> {
        if a > 10 return "big"
        return "small"
      }
    `)).toThrow(parenRule);
  });

  it('a write on the same line doesn\'t end it, even after one name', () => {
    expect(() => compileTree(`
      n *Integer = 0
      @f! = (b Boolean) -> {
        if b n <- 1
        return n
      }
    `)).toThrow(parenRule);
  });

  it('a label exit doesn\'t end it', () => {
    expect(() => compileTree(`
      @f = {
        catch #done {
          if true #done
        }
        return 1
      }
    `)).toThrow(parenRule);
  });

  it('a group that opens it ends it', () => {
    expect(() => compileTree(`
      @f = (a Integer, b Integer, c Integer) -> {
        x Integer = if (a + b) * 2 > c 1 else 0
        return x
      }
    `)).toThrow();
  });
});

// An early return is `if (c) return v`. `-> v` after an `if` is not a form on any
// path, so it never leaves the function.
describe('if — `-> v` is not a return', () => {
  it('in a handler body', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> {
        if (a > 10) -> "big"
        return "small"
      }
    `)).toThrow();
  });

  it('after else', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> {
        if (a > 10) return "big" else -> "small"
        return "x"
      }
    `)).toThrow();
  });

  it('in a lineal body', () => {
    expect(() => compileTree(`
      @f = (
        a Integer
      ) -->
        if (a > 10) -> "big"
        return "small"
      end @f
    `)).toThrow();
  });

  it('in a while body', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> {
        n *Integer = 0
        repeat while n < 3 {
          n <- n + 1
          if (a > 10) -> "big"
        }
        return "small"
      }
    `)).toThrow();
  });

  it('in a constructor block', () => {
    expect(() => compileTree(`
      C = (a Integer) -> *{
        if (a > 10) -> "big"
        @get = () -> a
      }
      @f = () -> C(1).get()
    `)).toThrow();
  });

  it('in an if used as a value', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> {
        x Text = if (a > 10) -> "big" else "small"
        return x
      }
    `)).toThrow();
  });

  it('before a write', () => {
    expect(() => compileTree(`
      n *Integer = 0
      @f! = (a Integer) -> {
        if (a > 10) -> n <- 1
        return n
      }
    `)).toThrow();
  });

  it('in a clause body', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> {
        r Text = a |> (
          (x Integer) -> {
            if (x > 10) -> "big"
            "small"
          }
        )
        return r
      }
    `)).toThrow();
  });
});

// An `if` used as a value gives a value from each branch; leaving the function is
// the statement `if (c) return v`.
describe('if — a return in an if used as a value', () => {
  it('is an error', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> {
        x Text = if (a > 10) return "big" else "small"
        return x
      }
    `)).toThrow("A branch of an 'if' used as a value can't return: write 'if (c) return v' as its own statement");
  });

  it('is an error beside a write', () => {
    expect(() => compileTree(`
      n *Integer = 0
      @g! = (a Integer) -> {
        x Integer = if (a > 10) return 7 else (n <- 2)
        return x
      }
    `)).toThrow("A branch of an 'if' used as a value can't return");
  });

  it('is an error nested in a braced branch', () => {
    expect(() => compileTree(`
      @f = (a Integer, b Boolean) -> {
        x Integer = if (a > 10) {
          if (b) return 1
          2
        } else 3
        return x
      }
    `)).toThrow("A branch of an 'if' used as a value can't return");
  });
});

// A branch's body is checked as a function body is, with the names around it.
describe('if — a branch body is checked', () => {
  it('a bind in a branch of an if used as a value', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> {
        r Integer = if (n > 0) {
          t Text = n
          1
        } else { 2 }
        return r
      }
    `)).toThrow("Cannot bind 't Text' to 'n', which is Integer");
  });

  it('a bind in the else branch', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> {
        r Integer = if (n > 0) { 1 } else {
          t Text = n
          2
        }
        return r
      }
    `)).toThrow("Cannot bind 't Text' to 'n', which is Integer");
  });

  it('a bind in a branch of an if used as a statement, nested', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> {
        if (n > 0) {
          if (n > 1) {
            t Text = n
          }
        }
        return 2
      }
    `)).toThrow("Cannot bind 't Text' to 'n', which is Integer");
  });
});
