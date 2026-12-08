import { expectBehavior, compileSource } from '../helpers.js';

describe('lineal function — runtime', () => {
  const script = String.raw`
    \ lineal function — param styles
    getFortyTwo = () -->
      return result: 42
    end getFortyTwo

    getFortyTwoExplicit = () -->
      return result: 42
    end getFortyTwoExplicit

    double = (
      n Integer
    ) -->
      return result: (n * 2)
    end double

    add = (
      a Integer
      b Integer
    ) -->
      return result: (a + b)
    end add

    greet = (
      name: Text
    ) -->
      return result: name
    end greet

    mix = (
      n Integer
      label: Text
    ) -->
      return result: n
    end mix

    extract = (
      tag: t Text
    ) -->
      return result: t
    end extract

    \ lineal function — body and return forms
    compute = (
      n Integer
    ) -->
      doubled Integer = n * 2
      return result: doubled
    end compute

    info = (
      n Integer
    ) -->
      doubled Integer = n * 2
      return
        x: doubled
        y: "hello"
    end info

    denseReturnInline = (
      a Integer
      b Integer
    ) -->
      sum Integer = a + b
      return (a, b, :sum, product: (a * b))
    end denseReturnInline

    denseReturnMulti = (
      n Integer
    ) -->
      doubled Integer = n * 2
      return (
        n,
        :doubled,
        label: "done"
      )
    end denseReturnMulti

    \ lineal function — composition
    @multiFn = () -->
      result: a Integer = double(5)
      result: b Integer = triple(5)
      return sum: (a + b)
    end @multiFn

    @denseSpacious = () -->
      fn = (a Integer) -> { a + 1 }
      result: squared Integer = square(5)
      extra Integer = fn(squared)
      return :extra
    end @denseSpacious

    triple = (
      n Integer
    ) -->
      return result: (n * 3)
    end triple

    quad = (
      n Integer
    ) -->
      result: d Integer = double(n)
      return result: d * 2
    end quad

    square = (
      n Integer
    ) -->
      return result: (n * n)
    end square

    \ lineal function — optional params
    addTyped = (
      a Integer
      b Integer = 0
    ) -->
      return result: (a + b)
    end addTyped

    addInferred = (
      a Integer
      b=1000
    ) -->
      return result: (a + b)
    end addInferred

    addNamed = (
      a: Integer
      b: Integer = 50
    ) -->
      return result: (a + b)
    end addNamed
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Param styles
  // ═══════════════════════════════════════════════════════════════════════════════

  it('lineal function — param styles — no-arg — single =', async () => {
    await expectBehavior(script, { input: { id: '1', test: { op: '~getFortyTwo' }, from: 't' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 't' } });
  });

  it('lineal function — param styles — no-arg — double =', async () => {
    await expectBehavior(script, { input: { id: '2', test: { op: '~getFortyTwoExplicit' }, from: 't' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 't' } });
  });

  it('lineal function — param styles — single positional param', async () => {
    await expectBehavior(script, { input: { id: '3', test: { op: [[5], '~double'], ty: [['Integer']] }, from: 't' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 't' } });
  });

  it('lineal function — param styles — multiple positional params', async () => {
    await expectBehavior(script, { input: { id: '4', test: { op: [[3, 4], '~add'], ty: [['Integer', 'Integer']] }, from: 't' } }, { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 't' } });
  });

  it('lineal function — param styles — named param (sigil)', async () => {
    await expectBehavior(script, { input: { id: '5', test: { op: [[{ name: 'world' }], '~greet'], ty: [[{ name: 'Text' }]] }, from: 't' } }, { output: { id: '5', 'ty': [{ result: 'Text' }], re: [{ result: 'world' }], to: 't' } });
  });

  it('lineal function — param styles — mixed positional + named', async () => {
    await expectBehavior(script, { input: { id: '6', test: { op: [[10, { label: 'hi' }], '~mix'], ty: [['Integer', { label: 'Text' }]] }, from: 't' } }, { output: { id: '6', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 't' } });
  });

  it('lineal function — param styles — key-mapped param', async () => {
    await expectBehavior(script, { input: { id: '7', test: { op: [[{ tag: 'hello' }], '~extract'], ty: [[{ tag: 'Text' }]] }, from: 't' } }, { output: { id: '7', 'ty': [{ result: 'Text' }], re: [{ result: 'hello' }], to: 't' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Body and return forms
  // ═══════════════════════════════════════════════════════════════════════════════

  it('lineal function — body and return forms — multi-statement body', async () => {
    await expectBehavior(script, { input: { id: '1', test: { op: [[5], '~compute'], ty: [['Integer']] }, from: 't' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 't' } });
  });

  it('lineal function — body and return forms — lineal return (-> on own line, fields below)', async () => {
    await expectBehavior(script, { input: { id: '2', test: { op: [[5], '~info'], ty: [['Integer']] }, from: 't' } }, { output: { id: '2', 'ty': [{ x: 'Integer', y: 'Text' }], re: [{ x: 10, y: 'hello' }], to: 't' } });
  });

  it('lineal function — body and return forms — delimited return — single-line ->(…)', async () => {
    await expectBehavior(script,
      { input: { id: '3', test: { op: [[3, 4], '~denseReturnInline'], ty: [['Integer', 'Integer']] }, from: 't' } },
      { output: { id: '3', 'ty': ['Integer', 'Integer', { sum: 'Integer', product: 'Integer' }], re: [3, 4, { sum: 7, product: 12 }], to: 't' } },
    );
  });

  it('lineal function — body and return forms — delimited return — multiline ->(…)', async () => {
    await expectBehavior(script,
      { input: { id: '4', test: { op: [[5], '~denseReturnMulti'], ty: [['Integer']] }, from: 't' } },
      { output: { id: '4', 'ty': ['Integer', { doubled: 'Integer', label: 'Text' }], re: [5, { doubled: 10, label: 'done' }], to: 't' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Composition
  // ═══════════════════════════════════════════════════════════════════════════════

  it('lineal function — composition — multiple lineal functions in same actor', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'multiFn', from: 'c' } }, { output: { id: '1', 'ty': [{ sum: 'Integer' }], re: [{ sum: 25 }], to: 'c' } });
  });

  it('lineal function — composition — lineal function calls another lineal function', async () => {
    await expectBehavior(script, { input: { id: '2', test: { op: [[5], '~quad'], ty: [['Integer']] }, from: 't' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 20 }], to: 't' } });
  });

  it('lineal function — composition — lineal top-level + delimited lambda in public function', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'denseSpacious', from: 'c' } }, { output: { id: '3', 'ty': [{ extra: 'Integer' }], re: [{ extra: 26 }], to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Lineal function — optional params
  // ═══════════════════════════════════════════════════════════════════════════════

  it('lineal function — optional params — typed default — both provided', async () => {
    await expectBehavior(script, { input: { id: '1', test: { op: [[3, 7], '~addTyped'], ty: [['Integer', 'Integer']] }, from: 't' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 't' } });
  });

  it('lineal function — optional params — typed default — omitted uses 0', async () => {
    await expectBehavior(script, { input: { id: '2', test: { op: [[3], '~addTyped'], ty: [['Integer']] }, from: 't' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 3 }], to: 't' } });
  });

  it('lineal function — optional params — inferred default — both provided', async () => {
    await expectBehavior(script, { input: { id: '3', test: { op: [[3, 7], '~addInferred'], ty: [['Integer', 'Integer']] }, from: 't' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 't' } });
  });

  it('lineal function — optional params — inferred default — omitted uses 1000', async () => {
    await expectBehavior(script, { input: { id: '4', test: { op: [[3], '~addInferred'], ty: [['Integer']] }, from: 't' } }, { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 1003 }], to: 't' } });
  });

  it('lineal function — optional params — named default — both provided', async () => {
    await expectBehavior(script, { input: { id: '5', test: { op: [[{ a: 3, b: 7 }], '~addNamed'], ty: [[{ a: 'Integer', b: 'Integer' }]] }, from: 't' } }, { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 't' } });
  });

  it('lineal function — optional params — named default — omitted uses 50', async () => {
    await expectBehavior(script, { input: { id: '6', test: { op: [[{ a: 3 }], '~addNamed'], ty: [[{ a: 'Integer' }]] }, from: 't' } }, { output: { id: '6', 'ty': [{ result: 'Integer' }], re: [{ result: 53 }], to: 't' } });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile errors
// ═══════════════════════════════════════════════════════════════════════════════

describe('lineal function — compile errors', () => {
  it('assigning result of silent function is a compile error', () => {
    expect(() => compileSource(`
      @test = () -->
        result Integer = fire.()
        return result
      end @test
      fire. = () -->
      end fire
    `)).toThrow(/'fire\.' is silent/);
  });

  it('public and private function with same base name can coexist', () => {
    expect(() => compileSource(`
      @square = () -->
        return result: 0
      end @square

      square = (
        num Integer
      ) -->
        return (result: num)
      end square
    `)).not.toThrow();
  });

  it('single = with typed param is valid (whitespace type syntax)', () => {
    // With whitespace type syntax, `n Integer` is a valid single-param declaration
    // so a single = delimiter suffices when the param has a type
    expect(() => compileSource(`
      @go = () -->
        result: x Integer = double(5)
        return :x
      end @go

      double = () -->
        n Integer
        return result: (n * 2)
      end double
    `)).not.toThrow();
  });

  it("'=' at the end of a name's line owes a value: it doesn't open the lineal form", () => {
    expect(() => compileSource(`
      @go =
        return answer: "x"
    `)).toThrow(/'return' cannot be the right-hand side of '='/);
  });

  it('a name, then params on the next lines, then `=` alone, is no function', () => {
    expect(() => compileSource(`
      double
        n Integer
        =
        return result: (n * 2)
    `)).toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Silent function + edge cases
// ═══════════════════════════════════════════════════════════════════════════════

const edgeCaseScript = `
  @goSilent! = () -->
    fire...
    return answer: "ok"
  end @goSilent!

  fire. = () -->
  end fire

  @fooDblCall = () -->
    result: a Integer = square(3)
    result: b Integer = square(4)
    return sum: (a + b)
  end @fooDblCall

  square = (
    num Integer
  ) -->
    sq Integer = num * num
    return (result: sq)
  end square

  @testUnwrap = () -->
    a Integer = getOne()
    return result: a
  end @testUnwrap

  getOne = () -->
    return 42
  end getOne

  @testTooMany = () -->
    a Integer = getTwo()
    return result: a
  end @testTooMany

  getTwo = () -->
    return (1, 2)
  end getTwo

  @fooStruct = () -->
    s (result: Integer) = square(10)
    result: x Integer = s
    return :x
  end @fooStruct

  @sum = (
    a Integer
    b Integer
  ) -->
    s Integer = a + b

    t Integer = s * 2
    t
  end @sum
`;

describe('lineal function — silent (. stop)', () => {
  it('side-effect-only function with dot', async () => {
    await expectBehavior(edgeCaseScript, { input: { id: '1', op: 'goSilent!', from: 'c' } }, { output: { id: '1', 'ty': [{ answer: 'Text' }], re: [{ answer: 'ok' }], to: 'c' } });
  });
});

describe('lineal function — a reply bound whole', () => {

  it('result assigned as a whole tuple, then destructured', async () => {
    await expectBehavior(edgeCaseScript,
      { input: { id: '1', op: 'fooStruct', from: 'caller' } },
      { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 100 }], to: 'caller' } },
    );
  });
});

describe('lineal function — edge cases', () => {
  it('same function called twice with different args', async () => {
    await expectBehavior(edgeCaseScript,
      { input: { id: '1', op: 'fooDblCall', from: 'caller' } },
      { output: { id: '1', 'ty': [{ sum: 'Integer' }], re: [{ sum: 25 }], to: 'caller' } },
    );
  });

  it('plain assign from function returning 1 positional unwraps correctly', async () => {
    await expectBehavior(edgeCaseScript,
      { input: { id: '1', op: 'testUnwrap', from: 'caller' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'caller' } },
    );
  });

  it('plain assign from function returning 2 positionals throws at runtime', async () => {
    await expectBehavior(edgeCaseScript,
      { input: { id: '1', op: 'testTooMany', from: 'caller' } },
      { output: { id: '1', ex: { testTooMany: "'a': the destructure got 2 values for 1" }, to: 'caller' } },
    );
  });
});

// A lineal function (notes/lineal-bodies-2026-12-02.md): params in parens, on one line or one
// per line, `-->`, the body, and a closer naming the binding as written.
describe('lineal function — forms and closers', () => {
  it('a public function closes with end @name', () => {
    expect(() => compileSource(`
      @one = (n Integer) -->
        n + 1
      end @one
      @two = (n Integer) -->
        n + 2
      end @two
    `)).not.toThrow();
  });

  it('a private function closes with end #name', () => {
    expect(() => compileSource(`
      #helper = (n Integer) -->
        n * 2
      end #helper
      @go = () -> #helper(2)
    `)).not.toThrow();
  });

  it('a protected function and a local one', () => {
    expect(() => compileSource(`
      twice = (n Integer) -->
        n * 2
      end twice
      @go = (k Integer) -> {
        thrice = (n Integer) -->
          n * 3
        end thrice
        r Integer = twice(k) + thrice(k)
        return r
      }
    `)).not.toThrow();
  });

  it('a return type before the arrow', () => {
    expect(() => compileSource(`
      @f = (k Integer) : Integer -->
        k
      end @f
    `)).not.toThrow();
  });

  it('a silent function\'s closer leaves its dot off', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @log. = (k Integer) -->
        n <- k
      end @log
    `)).not.toThrow();
  });

  it('set and update', () => {
    expect(() => compileSource(`
      C = *{
        v *Integer = 0
        set = (x Integer) -->
          v <- x
        end set
        update = (x Integer) -->
          v <- v + x
        end update
      }
      @go = () -> 1
    `)).not.toThrow();
  });

  it('the name in parens', () => {
    expect(() => compileSource(`
      #helper = (n Integer) -->
        n * 2
      end(#helper)
      twice = (n Integer) -->
        n * 2
      end(twice)
      @go = (k Integer) -->
        r Integer = #helper(k) + twice(k)
        return r
      end(@go)
    `)).not.toThrow();
  });

  it('the name written against end is no closer', () => {
    expect(() => compileSource(`
      @go = (k Integer) -->
        k
      end@go
    `)).toThrow();
  });

  it('a closer names the binding as it is bound', () => {
    expect(() => compileSource(`
      parse = (t Text) -->
        t
      end #parse
      @go = () -> parse("x")
    `)).toThrow("'end #parse' doesn't close 'parse': write 'end parse'");
  });

  it('the end of the file closes every body still open', () => {
    expect(() => compileSource(`
      @first = () -> 1
      Box = *(seed Integer) -->
        @get = () -->
          seed
    `)).not.toThrow();
  });
});

describe('lineal function — a closer and a blank line at runtime', () => {

  it('replies its tail, past the blank line', async () => {
    await expectBehavior(edgeCaseScript,
      { input: { id: '1', op: [[2, 3], 'sum'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', re: [10], ty: ['Integer'], to: 'c' } },
    );
  });
});
