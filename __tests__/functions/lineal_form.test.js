import { expectBehavior, compileSource } from '../helpers.js';

describe('lineal function — runtime', () => {
  const script = String.raw`
    \ lineal function — param styles
    @noArgSingle = () -->
      result: x Integer = getFortyTwo()
      return :x
    end@noArgSingle

    @noArgDouble = () -->
      result: x Integer = getFortyTwoExplicit()
      return :x
    end@noArgDouble

    @singlePos = () -->
      result: x Integer = double(5)
      return :x
    end@singlePos

    @multiPos = () -->
      result: s Integer = add(3, 4)
      return :s
    end@multiPos

    @named = () -->
      result: msg Text = greet(name: "world")
      return :msg
    end@named

    @mixed = () -->
      result: x Integer = mix(10, label: "hi")
      return :x
    end@mixed

    @keyed = () -->
      result: x Text = extract(tag: "hello")
      return :x
    end@keyed

    getFortyTwo = () -->
      return result: 42
    end#getFortyTwo

    getFortyTwoExplicit = () -->
      return result: 42
    end#getFortyTwoExplicit

    double = (
      n Integer
    ) -->
      return result: (n * 2)
    end#double

    add = (
      a Integer
      b Integer
    ) -->
      return result: (a + b)
    end#add

    greet = (
      name: Text
    ) -->
      return result: name
    end#greet

    mix = (
      n Integer
      label: Text
    ) -->
      return result: n
    end#mix

    extract = (
      tag: t Text
    ) -->
      return result: t
    end#extract

    \ lineal function — body and return forms
    @multiStmt = () -->
      result: x Integer = compute(5)
      return :x
    end@multiStmt

    @spaciousReturn = () -->
      x: a Integer, y: b Text = info(5)
      return :a, :b
    end@spaciousReturn

    @denseInline = () -->
      p Integer, q Integer, sum: Integer, product: prod Integer = denseReturnInline(3, 4)
      return :p, :q, :sum, :prod
    end@denseInline

    @denseMulti = () -->
      v Integer, doubled: Integer, label: lbl Text = denseReturnMulti(5)
      return :v, :doubled, :lbl
    end@denseMulti

    compute = (
      n Integer
    ) -->
      doubled Integer = n * 2
      return result: doubled
    end#compute

    info = (
      n Integer
    ) -->
      doubled Integer = n * 2
      return
        x: doubled
        y: "hello"
    end#info

    denseReturnInline = (
      a Integer
      b Integer
    ) -->
      sum Integer = a + b
      return (a, b, :sum, product: (a * b))
    end#denseReturnInline

    denseReturnMulti = (
      n Integer
    ) -->
      doubled Integer = n * 2
      return (
        n,
        :doubled,
        label: "done"
      )
    end#denseReturnMulti

    \ lineal function — composition
    @multiFn = () -->
      result: a Integer = double(5)
      result: b Integer = triple(5)
      return sum: (a + b)
    end@multiFn

    @crossCall = () -->
      result: x Integer = quad(5)
      return :x
    end@crossCall

    @denseSpacious = () -->
      fn = (a) -> { a + 1 }
      result: squared Integer = square(5)
      extra Integer = fn(squared)
      return :extra
    end@denseSpacious

    triple = (
      n Integer
    ) -->
      return result: (n * 3)
    end#triple

    quad = (
      n Integer
    ) -->
      result: d Integer = double(n)
      return result: d * 2
    end#quad

    square = (
      n Integer
    ) -->
      return result: (n * n)
    end#square

    \ lineal function — optional params
    @testTypedBoth = () -->
      result: r Integer = addTyped(3, 7)
      return :r
    end@testTypedBoth

    @testTypedDefault = () -->
      result: r Integer = addTyped(3)
      return :r
    end@testTypedDefault

    @testInferredBoth = () -->
      result: r Integer = addInferred(3, 7)
      return :r
    end@testInferredBoth

    @testInferredDefault = () -->
      result: r Integer = addInferred(3)
      return :r
    end@testInferredDefault

    @testNamedBoth = () -->
      result: r Integer = addNamed(a: 3, b: 7)
      return :r
    end@testNamedBoth

    @testNamedDefault = () -->
      result: r Integer = addNamed(a: 3)
      return :r
    end@testNamedDefault

    addTyped = (
      a Integer
      b Integer = 0
    ) -->
      return result: (a + b)
    end#addTyped

    addInferred = (
      a Integer
      b=1000
    ) -->
      return result: (a + b)
    end#addInferred

    addNamed = (
      a: Integer
      b: Integer = 50
    ) -->
      return result: (a + b)
    end#addNamed
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Param styles
  // ═══════════════════════════════════════════════════════════════════════════════

  it('lineal function — param styles — no-arg — single =', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'noArgSingle', from: 'c' } }, { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 42 }], to: 'c' } });
  });

  it('lineal function — param styles — no-arg — double =', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'noArgDouble', from: 'c' } }, { output: { id: '2', 'ty': [{ x: 'Integer' }], re: [{ x: 42 }], to: 'c' } });
  });

  it('lineal function — param styles — single positional param', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'singlePos', from: 'c' } }, { output: { id: '3', 'ty': [{ x: 'Integer' }], re: [{ x: 10 }], to: 'c' } });
  });

  it('lineal function — param styles — multiple positional params', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'multiPos', from: 'c' } }, { output: { id: '4', 'ty': [{ s: 'Integer' }], re: [{ s: 7 }], to: 'c' } });
  });

  it('lineal function — param styles — named param (sigil)', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'named', from: 'c' } }, { output: { id: '5', 'ty': [{ msg: 'Text' }], re: [{ msg: 'world' }], to: 'c' } });
  });

  it('lineal function — param styles — mixed positional + named', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'mixed', from: 'c' } }, { output: { id: '6', 'ty': [{ x: 'Integer' }], re: [{ x: 10 }], to: 'c' } });
  });

  it('lineal function — param styles — key-mapped param', async () => {
    await expectBehavior(script, { input: { id: '7', op: 'keyed', from: 'c' } }, { output: { id: '7', 'ty': [{ x: 'Text' }], re: [{ x: 'hello' }], to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Body and return forms
  // ═══════════════════════════════════════════════════════════════════════════════

  it('lineal function — body and return forms — multi-statement body', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'multiStmt', from: 'c' } }, { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 10 }], to: 'c' } });
  });

  it('lineal function — body and return forms — lineal return (-> on own line, fields below)', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'spaciousReturn', from: 'c' } }, { output: { id: '2', 'ty': [{ a: 'Integer', b: 'Text' }], re: [{ a: 10, b: 'hello' }], to: 'c' } });
  });

  it('lineal function — body and return forms — delimited return — single-line ->(…)', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'denseInline', from: 'c' } },
      { output: { id: '3', 'ty': [{ p: 'Integer', q: 'Integer', sum: 'Integer', prod: 'Integer' }], re: [{ p: 3, q: 4, sum: 7, prod: 12 }], to: 'c' } },
    );
  });

  it('lineal function — body and return forms — delimited return — multiline ->(…)', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'denseMulti', from: 'c' } },
      { output: { id: '4', 'ty': [{ v: 'Integer', doubled: 'Integer', lbl: 'Text' }], re: [{ v: 5, doubled: 10, lbl: 'done' }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Composition
  // ═══════════════════════════════════════════════════════════════════════════════

  it('lineal function — composition — multiple lineal functions in same actor', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'multiFn', from: 'c' } }, { output: { id: '1', 'ty': [{ sum: 'Integer' }], re: [{ sum: 25 }], to: 'c' } });
  });

  it('lineal function — composition — lineal function calls another lineal function', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'crossCall', from: 'c' } }, { output: { id: '2', 'ty': [{ x: 'Integer' }], re: [{ x: 20 }], to: 'c' } });
  });

  it('lineal function — composition — lineal top-level + delimited lambda in public function', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'denseSpacious', from: 'c' } }, { output: { id: '3', 'ty': [{ extra: 'Integer' }], re: [{ extra: 26 }], to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Lineal function — optional params
  // ═══════════════════════════════════════════════════════════════════════════════

  it('lineal function — optional params — typed default — both provided', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'testTypedBoth', from: 'c' } }, { output: { id: '1', 'ty': [{ r: 'Integer' }], re: [{ r: 10 }], to: 'c' } });
  });

  it('lineal function — optional params — typed default — omitted uses 0', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'testTypedDefault', from: 'c' } }, { output: { id: '2', 'ty': [{ r: 'Integer' }], re: [{ r: 3 }], to: 'c' } });
  });

  it('lineal function — optional params — inferred default — both provided', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'testInferredBoth', from: 'c' } }, { output: { id: '3', 'ty': [{ r: 'Integer' }], re: [{ r: 10 }], to: 'c' } });
  });

  it('lineal function — optional params — inferred default — omitted uses 1000', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'testInferredDefault', from: 'c' } }, { output: { id: '4', 'ty': [{ r: 'Integer' }], re: [{ r: 1003 }], to: 'c' } });
  });

  it('lineal function — optional params — named default — both provided', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'testNamedBoth', from: 'c' } }, { output: { id: '5', 'ty': [{ r: 'Integer' }], re: [{ r: 10 }], to: 'c' } });
  });

  it('lineal function — optional params — named default — omitted uses 50', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'testNamedDefault', from: 'c' } }, { output: { id: '6', 'ty': [{ r: 'Integer' }], re: [{ r: 53 }], to: 'c' } });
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
      end@test
      fire. = () -->
      end#fire
    `)).toThrow(/'fire\.' is silent/);
  });

  it('public and private function with same base name can coexist', () => {
    expect(() => compileSource(`
      @square = () -->
        return result: 0
      end@square

      square = (
        num Integer
      ) -->
        return (result: num)
      end#square
    `)).not.toThrow();
  });

  it('single = with typed param is valid (whitespace type syntax)', () => {
    // With whitespace type syntax, `n Integer` is a valid single-param declaration
    // so a single = delimiter suffices when the param has a type
    expect(() => compileSource(`
      @go = () -->
        result: x Integer = double(5)
        return :x
      end@go

      double = () -->
        n Integer
        return result: (n * 2)
      end#double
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
  end@goSilent!

  fire. = () -->
  end#fire

  @fooStruct = () -->
    s Object = square(10)
    result: x Integer = s
    return :x
  end@fooStruct

  @fooDblCall = () -->
    result: a Integer = square(3)
    result: b Integer = square(4)
    return sum: (a + b)
  end@fooDblCall

  square = (
    num Integer
  ) -->
    sq Integer = num * num
    return (result: sq)
  end#square

  @testUnwrap = () -->
    a Integer = getOne()
    return result: a
  end@testUnwrap

  getOne = () -->
    return 42
  end#getOne

  @testTooMany = () -->
    a Integer = getTwo()
    return result: a
  end@testTooMany

  getTwo = () -->
    return (1, 2)
  end#getTwo
`;

describe('lineal function — silent (. stop)', () => {
  it('side-effect-only function with dot', async () => {
    await expectBehavior(edgeCaseScript, { input: { id: '1', op: 'goSilent!', from: 'c' } }, { output: { id: '1', 'ty': [{ answer: 'Text' }], re: [{ answer: 'ok' }], to: 'c' } });
  });
});

describe('lineal function — edge cases', () => {
  it('result assigned as whole Object, then destructured', async () => {
    await expectBehavior(edgeCaseScript,
      { input: { id: '1', op: 'fooStruct', from: 'caller' } },
      { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 100 }], to: 'caller' } },
    );
  });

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
  it('a public function closes with end@name or end#@name', () => {
    expect(() => compileSource(`
      @one = (n Integer) -->
        n + 1
      end@one
      @two = (n Integer) -->
        n + 2
      end#@two
    `)).not.toThrow();
  });

  it('a private function closes with end#name', () => {
    expect(() => compileSource(`
      #helper = (n Integer) -->
        n * 2
      end#helper
      @go = () -> #helper(2)
    `)).not.toThrow();
  });

  it('a protected function and a local one', () => {
    expect(() => compileSource(`
      twice = (n Integer) -->
        n * 2
      end#twice
      @go = (k Integer) -> {
        thrice = (n Integer) -->
          n * 3
        end#thrice
        r Integer = twice(k) + thrice(k)
        return r
      }
    `)).not.toThrow();
  });

  it('a return type before the arrow', () => {
    expect(() => compileSource(`
      @f = (k Integer) : Integer -->
        k
      end@f
    `)).not.toThrow();
  });

  it('a silent function\'s closer leaves its dot off', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @log. = (k Integer) -->
        n <- k
      end@log
    `)).not.toThrow();
  });

  it('set and update', () => {
    expect(() => compileSource(`
      C = *{
        v *Integer = 0
        set = (x Integer) -->
          v <- x
        end#set
        update = (x Integer) -->
          v <- v + x
        end#update
      }
      @go = () -> 1
    `)).not.toThrow();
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
  const script = `
    @sum = (
      a Integer
      b Integer
    ) -->
      s Integer = a + b

      t Integer = s * 2
      t
    end@sum
  `;

  it('replies its tail, past the blank line', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2, 3], 'sum'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', re: [10], ty: ['Integer'], to: 'c' } },
    );
  });
});
