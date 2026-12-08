import { expectBehavior, compileSource } from '../helpers.js';

describe('if — runtime', () => {
  const script = String.raw`
    \ Boolean literals
      @boolTrue = { result Integer = if (true) 1 else 0; return :result }
      @boolFalse = { result Integer = if (false) 1 else 0; return :result }
      @nullFalsy = () -->
        cond Integer | null = null
        result Integer = if (cond) 1 else 0
        return :result
      end @nullFalsy
      @zeroTruthy = () -->
        result Integer = if (0) 1 else 99
        return :result
      end @zeroTruthy

    \ Comparison operators
      @eqTrue = () -->
        x Integer = 5
        result Integer = if (x == 5) 1 else 0
        return :result
      end @eqTrue

      @neqTrue = () -->
        x Integer = 5
        result Integer = if (x != 3) 1 else 0
        return :result
      end @neqTrue

      @gtTrue = () -->
        x Integer = 10
        result Integer = if (x > 5) 1 else 0
        return :result
      end @gtTrue

      @ltTrue = () -->
        x Integer = 3
        result Integer = if (x < 5) 1 else 0
        return :result
      end @ltTrue

      @gteTrue = () -->
        x Integer = 5
        result Integer = if (x >= 5) 1 else 0
        return :result
      end @gteTrue

      @lteTrue = () -->
        x Integer = 5
        result Integer = if (x <= 5) 1 else 0
        return :result
      end @lteTrue

    \ if/else expression
      @singleLine = () -->
        cond Boolean = true
        x Integer = if (cond) 10 else 20
        return result: x
      end @singleLine

      @blockForm = () -->
        x Integer = 1
        result Text = if x == 1 {
          "abc"
        } else {
          "def"
        }
        return :result
      end @blockForm

      @elseIf = () -->
        x Integer = 2
        result Integer = if (x == 1) 10 else if (x == 2) 20 else 30
        return :result
      end @elseIf

      \ An 'if' ending a branch's block is the branch's value, in an else or a then.
      @ifInBranch = (a Integer, b Integer) -> {
        r Integer = if a < 0 { 0 } else { if a > b { 1 } else { 2 } }
        t Integer = if a > 0 { if b > 0 { 3 } else { 4 } } else { 5 }
        return r, t
      }

      @newName = () -->
        x Integer = 10
        result Integer = if true {
          y Integer = 99
        } else {
          0
        }
        return :x, :result
      end @newName

      @readOuter = () -->
        x Integer = 7
        result Integer = if true {
          x
        } else {
          0
        }
        return :result
      end @readOuter

    \ if without else + function call
      @noElseFalse = () -->
        result Integer | null = if (false) 42
        return :result
      end @noElseFalse

      @noElseTrue = () -->
        result Integer | null = if (true) 42
        return :result
      end @noElseTrue

      \ A braced body's tail is its value: an 'if' there too.
      @tailIf = (n Integer) -> {
        if n == 0 { "zero" } else { "more" }
      }

      @tailIfCall = (n Integer) -> {
        if n == 0 { 0 } else { twice(n) }
      }

      twice = (n Integer) -> n * 2

      @tailIfLambda = {
        size = (n Integer) -> {
          if n > 1 { "big" } else { "small" }
        }
        s Text = size(5)
        return s
      }

      @fnCallInIf = () -->
        x Integer = 5
        result Integer = if x > 3 {
          result: sq Integer = square(x)
          sq
        } else {
          0
        }
        return :result
      end @fnCallInIf

      square = (
        num Integer
      ) -->
        sq Integer = num * num
        return (result: sq)
      end square

    \ a new name inside a branch
    @Box = *{
      @one = { return 1 }
      @rebound = (c Boolean) -> {
        r = 5
        if c {
          s Integer = 2
          return s
        }
        return r
      }
    }

    @plain = (c Boolean) -> {
      r = 5
      if c {
        s Integer = 2
        return s
      }
      return r
    }
    @instance = (c Boolean) -> {
      b = @Box()
      r = 5
      if c {
        s Integer = b.one()
        return s
      }
      return r
    }
    @fromItself = (c Boolean) -> {
      r = 5
      if c {
        s Integer = r + 1
        return s
      }
      return r
    }
    @twice = (c Boolean) -> {
      r = 5
      if c {
        s Integer = 2
        s = s + 1
        return s
      }
      return r
    }
    @inExpression = (c Boolean) -> {
      r = 5
      if c {
        s Integer = 2
        return s + 10
      }
      return r + 10
    }
    @elseBranch = (c Boolean) -> {
      r = 5
      if c {
        return r
      } else {
        s Integer = 2
        return s
      }
    }
    @elseIf5 = (c Boolean) -> {
      r = 5
      if c {
        return r
      } else if true {
        s Integer = 2
        return s
      }
      return r
    }
    @nested = (c Boolean) -> {
      r = 5
      if c {
        s Integer = 2
        if c {
          t Integer = 3
          return t
        }
        return s
      }
      return r
    }
    @nestedOuter = (c Boolean) -> {
      r = 5
      if c {
        s Integer = 2
        if false {
          t Integer = 3
        }
        return s
      }
      return r
    }
    @fallsThrough = (c Boolean) -> {
      r = 5
      if c {
        s Integer = 2
      }
      return r
    }
    @onInstance = (c Boolean) -> {
      b = @Box()
      return b.rebound(c)
    }
    rebound = (c Boolean) -> {
      r = 5
      if c {
        s Integer = 2
        return s
      }
      return r
    }
    reboundCall = (c Boolean) -> {
      b = @Box()
      r = 5
      if c {
        s Integer = b.one()
        return s
      }
      return r
    }
    @instanceTag = (c Boolean) -> {
      b = @Box()
      r = 5
      if c {
        s = b.one()
        return s
      }
      return r
    }
    @outerFromItself = {
      r = 5
      r = r + 1
      return r
    }
    @byName = (c Boolean) -> {
      r = 5
      if c {
        s Integer = 2
        return :s
      }
      return :r
    }

    \ a new name inside a branch of a lambda
    @inLambda = (c Boolean) -> {
      f = (d Boolean) -> {
        r = 5
        if d {
          s Integer = 2
          return s
        }
        return r
      }
      return f(c)
    }
    @inLambdaBound = (c Boolean) -> {
      f = (d Boolean) -> {
        r = 5
        if d {
          s Integer = 2
          return s
        }
        return r
      }
      x Integer = f(c)
      return x
    }
    viaLambda = (c Boolean) -> {
      f = (d Boolean) -> {
        r = 5
        if d {
          s Integer = 2
          return s
        }
        return r
      }
      return f(c)
    }
    @lambdaGuardNoRebind = (c Boolean) -> {
      f = (d Boolean) -> {
        if d {
          return 2
        }
        return 5
      }
      return f(c)
    }

    \ a new name in a loop
    @inLoop = (c Boolean) -> {
      r = 5
      repeat while c {
        if c {
          s Integer = 2
          return s
        }
      }
      return r
    }
    @inLoopBody = (c Boolean) -> {
      r Integer = 5
      repeat while c {
        s Integer = 2
        return s
      }
      return r
    }
    @fromOuterInLoopBody = (c Boolean) -> {
      r Integer = 5
      repeat while c {
        s Integer = r + 1
        return s
      }
      return r
    }
    @freshInLoopBody = (c Boolean) -> {
      repeat while c {
        s = 2
        return s
      }
      return 5
    }

    \ a bind after a branch
    n *Integer = 0

    bump! = {
      n <- n + 1
      return n
    }

    @rebound = (c Boolean) -> {
      r = 5
      if c { return r }
      r = 6
      return r
    }
    @reboundInExpression = (c Boolean) -> {
      r = 5
      if c { return r + 10 }
      r = 6
      return r + 10
    }
    @twoBranches = (a Boolean, b Boolean) -> {
      r = 1
      if a { return r }
      r = 2
      if b { return r }
      r = 3
      return r
    }
    @effect! = (c Boolean) -> {
      if c { return 0 }
      x = bump!()
      return x
    }
    @effectAfterBind! = (c Boolean) -> {
      r = 5
      if c { return r }
      x = bump!()
      return r, x
    }
    @statement! = (c Boolean) -> {
      r = 5
      if c { return r }
      bump!()
      return r, n
    }
    @written! = (c Boolean) -> {
      r = 5
      if c { return r }
      n <- 9
      return r, n
    }
    total = { return n }
    @reader = {
      x = total()
      return x
    }

    \ a literal return in a branch
    @mixed = (c Boolean) -> {
      if c {
        return "x"
      }
      return 9
    }

    \ a new name of another type inside a branch
    @otherType = (c Boolean) -> {
      r = 5
      if c {
        s Text = "x"
        return s
      }
      return r
    }
    otherType = (c Boolean) -> {
      r = 5
      if c {
        s Text = "x"
        return s
      }
      return r
    }

    \ a function param named like an outer name
    @positional = {
      r = 5
      f = (r Integer) -> { return r + 1 }
      x Integer = f(10)
      return r, x
    }
    @untyped = {
      r = 5
      f = (r Integer) -> { r + 1 }
      x Integer = f(10)
      return r, x
    }
    @arrow = {
      r = 5
      f = (r Integer) -> r + 1
      x Integer = f(10)
      return r, x
    }
    @named = {
      r = 5
      f = (r: Integer) -> { r + 1 }
      x Integer = f(r: 10)
      return r, x
    }
    @namedTyped = {
      r = 5
      f = (r: Integer) -> { return r + 1 }
      x Integer = f(r: 10)
      return r, x
    }
    @keyMapped = {
      r = 5
      f = (label: r Integer) -> { r + 1 }
      x Integer = f(label: 10)
      return r, x
    }
    @rebound11 = {
      r = 5
      f = (r Integer) -> {
        r = r + 1
        return r
      }
      x Integer = f(10)
      return r, x
    }
    @boundAfter = {
      f = (r Integer) -> { return r + 1 }
      x Integer = f(10)
      r = 5
      return r, x
    }
    @fromFile = {
      x Integer = addOne(10)
      return k, x
    }
    k = 5
    addOne = (k Integer) -> { return k + 1 }
    @handlerParam = (k Integer) -> {
      return k
    }
    @handlerNamed = (k: Integer) -> {
      return k
    }
    @handlerParamByName = (k Integer) -> {
      return :k
    }
    @handlerParamInBranch = (k Integer) -> {
      if k > 0 {
        return k
      }
      return 0
    }
    held *Integer = 0
    type Holder(Integer)
    @refShadowed = (held: Holder) -> {
      (got) = ...held
      return got
    }

    \ a function bound in a branch
    @inBranch = (c Boolean) -> {
      r = 5
      if c {
        f = (r Integer) -> { return r + 1 }
        x Integer = f(10)
        return r, x
      }
      return r
    }
    @returned = (c Boolean) -> {
      if c {
        f = (a Integer) -> { return a + 1 }
        return f(10)
      }
      return 0
    }
    @untyped12 = (c Boolean) -> {
      if c {
        f = (a Integer) -> { a + 1 }
        x Integer = f(10)
        return x
      }
      return 0
    }
    @arrow12 = (c Boolean) -> {
      if c {
        f = (a Integer) -> a + 1
        return f(10)
      }
      return 0
    }
    @captures = (c Boolean) -> {
      r = 5
      if c {
        s = 2
        f = (a Integer) -> { a + r + s }
        x Integer = f(10)
        return x
      }
      return r
    }
    @inElse = (c Boolean) -> {
      if c {
        return 0
      } else {
        f = (a Integer) -> { return a + 1 }
        return f(10)
      }
    }
    @siblings = (c Boolean) -> {
      if c {
        f = (a Integer) -> { return a + 1 }
        return f(10)
      } else {
        f = (a Integer) -> { return a + 2 }
        return f(10)
      }
    }
    @calledInNested = (c Boolean) -> {
      if c {
        f = (a Integer) -> { return a + 1 }
        if c {
          return f(10)
        }
        return 0
      }
      return 1
    }
    @inLoop12 = (c Boolean) -> {
      repeat while c {
        f = (a Integer) -> { return a + 1 }
        return f(10)
      }
      return 0
    }
    @writes! = (c Boolean) -> {
      if c {
        bumpHere! = {
          n <- n + 1
          return n
        }
        x Integer = bumpHere!()
        return x
      }
      return n
    }
    pane = (k Integer) -> {
      rows *List[Text] = ["a"]
      i *Integer = 0
      repeat while i < k {
        rows <- List.append(rows, "b")
        i <- i + 1
      }
      if k == 0 { ["-"] } else { rows }
    }
    @typedFromIf = (split Boolean) -> {
      p List[Text] = if split { pane(1) } else { pane(0) }
      s Integer = List.size(p)
      return s
    }
    matches = (s Text) -> s != "b"
    ticks *Integer = 0
    tick! = {
      ticks <- ticks + 1
      return true
    }
    @condCall = (s Text) -> {
      r Text = if matches(s) { "yes" } else { "no" }
      q Boolean = matches(s) and true
      return r: r, q: q
    }
    @condOnce! = {
      if tick!() { ticks <- ticks + 10 }
      return ticks
    }
    @whileCall = () -> {
      w *Integer = 0
      repeat while matches(Text.repeat("a", w)) and w < 3 { w <- w + 1 }
      return w
    }
    type Label(Text)
    lastLabel *Text = ""
    @labelIf! = (b Text) -> {
      if b != "" {
        v Label = Label(b)
        t Text = ...v
        lastLabel <- t
      }
    }
    @typedFromElseIf = (k Integer) -> {
      p List[Text] = if k < 0 { ["x"] } else if k > 0 { pane(k) } else { [] }
      s Integer = List.size(p)
      return s
    }
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Boolean literals (truthiness)
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Boolean literals — true literal is truthy', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'boolTrue', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  it('Boolean literals — false literal is falsy', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'boolFalse', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 0 }], to: 'c' } },
    );
  });

  it('Boolean literals — null is falsy', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'nullFalsy', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 0 }], to: 'c' } },
    );
  });

  it('Boolean literals — 0 (integer zero) is truthy', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'zeroTruthy', from: 'c' } },
      { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Comparison operators
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Comparison operators — == true case', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'eqTrue', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  it('Comparison operators — != true case', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'neqTrue', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  it('Comparison operators — > true case', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'gtTrue', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  it('Comparison operators — < true case', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'ltTrue', from: 'c' } },
      { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  it('Comparison operators — >= true case', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'gteTrue', from: 'c' } },
      { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  it('Comparison operators — <= true case', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'lteTrue', from: 'c' } },
      { output: { id: '6', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // if/else expression forms
  // ═══════════════════════════════════════════════════════════════════════════════

  it('if/else expression — single-line with type annotation on both branches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'singleLine', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('if/else expression — block form — last expression is the value', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'blockForm', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Text' }], re: [{ result: 'abc' }], to: 'c' } },
    );
  });

  it('if/else expression — a braced body that ends in an if replies with its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'tailIf'], 'ty': [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['zero'], to: 'c' }) },
      { input: { id: '2', op: [[3], 'tailIf'], 'ty': [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['more'], to: 'c' }) },
    );
  });

  it('if/else expression — a braced body that ends in an if replies with a call\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'tailIfCall'], 'ty': [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [6], to: 'c' }) },
    );
  });

  it('if/else expression — a lambda\'s braced body that ends in an if returns its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tailIfLambda', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['big'], to: 'c' }) },
    );
  });

  it('if/else expression — else if chain', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'elseIf', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 20 }], to: 'c' } },
    );
  });

  it('if/else expression — an if ending a branch\'s block is the branch\'s value, bound', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[5, 3], 'ifInBranch'], 'ty': [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '3', 'ty': ['Integer', 'Integer'], re: [1, 3], to: 'c' } },
    );
  });

  it('if/else expression — a new name in a block leaves the outer name unchanged', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'newName', from: 'c' } },
      { output: { id: '4', 'ty': [{ x: 'Integer', result: 'Integer' }], re: [{ x: 10, result: 99 }], to: 'c' } },
    );
  });

  it('if/else expression — block reads outer scope variables', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'readOuter', from: 'c' } },
      { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // if without else + function call in branch
  // ═══════════════════════════════════════════════════════════════════════════════

  it('if without else + function call — no-else if with false condition → result is null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'noElseFalse', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'null' }], re: [{ result: null }], to: 'c' } },
    );
  });

  it('if without else + function call — no-else if with true condition → result is value', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'noElseTrue', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('if without else + function call — function call inside if block branch', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'fnCallInIf', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 25 }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Shadowing a name inside a branch
  // ═══════════════════════════════════════════════════════════════════════════════

  it('a new name inside a branch — returns a new name holding a plain value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'plain'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [2], to: 'c' } },
    );
  });
  it('a new name inside a branch — a new name leaves the path that skips the branch alone', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'plain'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
    );
  });
  it('a new name inside a branch — returns a new name bound from an instance call', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'instance'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 'c' }) },
    );
  });
  it('a new name inside a branch — an instance call leaves the path that skips the branch alone', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'instance'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
    );
  });
  it('a new name inside a branch — reads the outer name on the right of a new name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'fromItself'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [6], to: 'c' }) },
    );
  });
  it('a new name inside a branch — rebinds a new name within its branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'twice'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [3], to: 'c' }) },
    );
  });
  it('a new name inside a branch — reads the new name inside an expression', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'inExpression'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [12], to: 'c' }) },
    );
  });
  it('a new name inside a branch — binds a new name in an else branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'elseBranch'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a new name inside a branch — the then branch still reads the outer value when else binds a new name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'elseBranch'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
    );
  });
  it('a new name inside a branch — binds a new name in an else-if branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'elseIf5'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a new name inside a branch — binds a new name in a nested branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'nested'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [3], to: 'c' }) },
    );
  });
  it('a new name inside a branch — a nested branch that is skipped leaves the enclosing name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'nestedOuter'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a new name inside a branch — a new name stays inside its branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'fallsThrough'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
    );
  });
  it('a new name inside a branch — works in a handler on an instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'onInstance'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a new name inside a branch — works in a private function', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[true], '~rebound'], ty: [['Boolean']] }, from: 't' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 't' }) },
    );
  });
  it('a new name inside a branch — works with an instance call in a private function', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[true], '~reboundCall'], ty: [['Boolean']] }, from: 't' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 't' }) },
    );
  });
  it('a new name inside a branch — a bind in the enclosing body reads the old value too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'outerFromItself', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [6], to: 'c' }) },
    );
  });
  it('a new name inside a branch — an untyped bind from an instance call takes the call\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'instanceTag'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
  it('a new name inside a branch — returns the new name by name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'byName'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', 'ty': [{ s: 'Integer' }], re: [{ s: 2 }], to: 'c' } },
    );
  });
  it('a new name inside a branch — the path that skips the branch returns the outer value by name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'byName'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ r: 5 }], to: 'c' }) },
    );
  });

  it('a new name inside a branch of a lambda — works in a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'inLambda'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a new name inside a branch of a lambda — works in a lambda whose result is bound', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'inLambdaBound'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a new name inside a branch of a lambda — works in a lambda returned from a private function', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[true], '~viaLambda'], ty: [['Boolean']] }, from: 't' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 't' }) },
    );
  });
  it('a new name inside a branch of a lambda — a returned lambda call with a branch and no new name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'lambdaGuardNoRebind'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });

  it('a new name in a loop — works directly in a loop body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'inLoopBody'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a new name in a loop — a loop body that never runs leaves the outer value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'inLoopBody'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
    );
  });
  it('a new name in a loop — reads the outer name on the right of a new name in a loop body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'fromOuterInLoopBody'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [6], to: 'c' }) },
    );
  });
  it('a new name in a loop — binds a new name in a loop body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'freshInLoopBody'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a new name in a loop — works in a branch inside a loop', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'inLoop'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a new name in a loop — a loop that never runs leaves the outer value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'inLoop'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
    );
  });

  it('a bind after a branch — a statement call after a branch that returns does not run', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'statement!'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
      { input: { id: '2', test: { get: '~n' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [0], to: 't' } },
    );
  });
  it('a bind after a branch — a statement call after a branch runs on the path past it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'statement!'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5, 1], to: 'c' }) },
    );
  });
  it('a bind after a branch — a write after a branch that returns does not run', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'written!'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
      { input: { id: '2', test: { get: '~n' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [0], to: 't' } },
    );
  });
  it('a bind after a branch — a function reads a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reader', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [0], to: 'c' }) },
    );
  });
  it('a bind after a branch — the branch reads the value from before it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'rebound'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
    );
  });
  it('a bind after a branch — the path past the branch reads the later value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'rebound'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [6], to: 'c' }) },
    );
  });
  it('a bind after a branch — the branch reads the earlier value inside an expression', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'reboundInExpression'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [15], to: 'c' }) },
    );
  });
  it('a bind after a branch — the first of two branches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true, false], 'twoBranches'], 'ty': [['Boolean', 'Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 'c' }) },
    );
  });
  it('a bind after a branch — the second of two branches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false, true], 'twoBranches'], 'ty': [['Boolean', 'Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [2], to: 'c' }) },
    );
  });
  it('a bind after a branch — past both branches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false, false], 'twoBranches'], 'ty': [['Boolean', 'Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [3], to: 'c' }) },
    );
  });
  it('a bind after a branch — a call after a branch that returns does not run', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'effect!'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [0], to: 'c' }) },
      { input: { id: '2', test: { get: '~n' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [0], to: 't' } },
    );
  });
  it('a bind after a branch — a call after a branch runs on the path past it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'effect!'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 'c' }) },
      { input: { id: '2', test: { get: '~n' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [1], to: 't' } },
    );
  });
  it('a bind after a branch — a call after a branch that reads an earlier bind does not run', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'effectAfterBind!'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
      { input: { id: '2', test: { get: '~n' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [0], to: 't' } },
    );
  });

  it('a literal return in a branch — is tagged for that path', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'mixed'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', 'ty': ['Text'], re: ['x'], to: 'c' } },
    );
  });
  it('a literal return in a branch — leaves the other path its own tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'mixed'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [9], to: 'c' } },
    );
  });

  it('a new name of another type inside a branch — returns a new name of another type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'otherType'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', 'ty': ['Text'], re: ['x'], to: 'c' } },
    );
  });
  it('a new name of another type inside a branch — the path that skips the branch returns the outer value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'otherType'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', 'ty': ['Integer'], re: [5], to: 'c' } },
    );
  });
  it('a new name of another type inside a branch — binds another type in a private function', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[true], '~otherType'], ty: [['Boolean']] }, from: 't' } },
      { output: expect.objectContaining({ id: '1', re: ['x'], to: 't' }) },
    );
  });

  for (const op of ['positional', 'untyped', 'arrow', 'named', 'namedTyped', 'keyMapped', 'rebound11', 'boundAfter']) {
    it(`${op}: the param inside the function, the outer value after it`, async () => {
      await expectBehavior(script,
        { input: { id: '1', op, from: 'c' } },
        { output: expect.objectContaining({ id: '1', re: [5, 11], to: 'c' }) },
      );
    });
  }
  it('a function param named like an outer name — a private function param can reuse a name from the file', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fromFile', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5, 11], to: 'c' }) },
    );
  });
  it('a function param named like an outer name — a handler param can reuse a name from the file', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[7], 'handlerParam'], 'ty': [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [7], to: 'c' }) },
    );
  });
  it('a function param named like an outer name — keeps its name in a reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[7], 'handlerParamByName'], 'ty': [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ k: 7 }], to: 'c' }) },
    );
  });
  it('a function param named like an outer name — is the param inside a branch too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[7], 'handlerParamInBranch'], 'ty': [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [7], to: 'c' }) },
    );
  });
  it('a function param named like an outer name — a named handler param keeps its key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ k: 7 }], 'handlerNamed'], 'ty': [[{ k: 'Integer' }]], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [7], to: 'c' }) },
    );
  });
  it('a function param named like an outer name — a param shadowing a ref cell reads as a value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ held: [7] }], 'refShadowed'], 'ty': [[{ held: ':Holder' }]], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [7], to: 'c' }) },
    );
  });

  it('a function bound in a branch — runs, with a param named like an outer name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'inBranch'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5, 11], to: 'c' }) },
    );
  });
  it('a function bound in a branch — the path that skips it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'inBranch'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [5], to: 'c' }) },
    );
  });
  it('a function bound in a branch — returns its call', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'returned'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [11], to: 'c' }) },
    );
  });
  it('a function bound in a branch — returns past it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'returned'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [0], to: 'c' }) },
    );
  });
  it('a function bound in a branch — its call bound with a type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'untyped12'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [11], to: 'c' }) },
    );
  });
  it('a function bound in a branch — works in arrow form', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'arrow12'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [11], to: 'c' }) },
    );
  });
  it('a function bound in a branch — captures outer and branch names', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'captures'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [17], to: 'c' }) },
    );
  });
  it('a function bound in a branch — works in an else branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'inElse'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [11], to: 'c' }) },
    );
  });
  it('a function bound in a branch — separate branches keep their own: then', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'siblings'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [11], to: 'c' }) },
    );
  });
  it('a function bound in a branch — separate branches keep their own: else', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'siblings'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [12], to: 'c' }) },
    );
  });
  it('a function bound in a branch — can be called from a nested branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'calledInNested'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [11], to: 'c' }) },
    );
  });
  it('a function bound in a branch — works in a loop body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'inLoop12'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [11], to: 'c' }) },
    );
  });
  it('a function bound in a branch — can write a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'writes!'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 'c' }) },
      { input: { id: '2', test: { get: '~n' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [1], to: 't' } },
    );
  });

  it('a typed bind of an if whose branch is a call reads the reply into its type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'typedFromIf'], ty: [['Boolean']], from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[false], 'typedFromIf'], ty: [['Boolean']], from: 'c' } },
      { output: { id: '2', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });

  it('and so does one whose call is in an else if', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'typedFromElseIf'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a call as a condition is its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['b'], 'condCall'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [{ r: 'no', q: false }], ty: [{ r: 'Text', q: 'Boolean' }], to: 'c' } },
      { input: { id: '2', op: [['a'], 'condCall'], ty: [['Text']], from: 'c' } },
      { output: { id: '2', re: [{ r: 'yes', q: true }], ty: [{ r: 'Text', q: 'Boolean' }], to: 'c' } },
      { input: { id: '3', op: 'whileCall', from: 'c' } },
      { output: { id: '3', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a call as a condition runs once', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'condOnce!', from: 'c' } },
      { output: { id: '1', re: [11], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a typed value bound and read as its text in an if block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['hi'], 'labelIf!'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', test: { get: '~lastLabel' }, from: 't' } },
      { output: { id: '2', re: ['hi'], ty: ['Text'], to: 't' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile errors
// ═══════════════════════════════════════════════════════════════════════════════

describe('if — compile errors', () => {
  it('plain assignment to outer-scope variable inside block → compile error', () => {
    expect(() => compileSource(`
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

  const rebindError = /cannot re-bind 'r'/i;
  it('untyped bind on an outer name in a statement if → compile error', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      @test = (c Boolean) -> {
        r = 5
        if c { return r } else { r = 2 }
        return r
      }
    `)).toThrow(rebindError);
  });
  it('in an else-if branch → compile error', () => {
    expect(() => compileSource(`
      @test = (c Boolean) -> {
        r = 5
        if c { return r } else if true { r = 2 }
        return r
      }
    `)).toThrow(rebindError);
  });
  it('on a value from a call → compile error', () => {
    expect(() => compileSource(`
      f = { return 1 }
      @test = (c Boolean) -> {
        r = f()
        if c { r = 2 }
        return r
      }
    `)).toThrow(rebindError);
  });
  it('on a param → compile error', () => {
    expect(() => compileSource(`
      @test = (r Integer) -> {
        if true { r = 2 }
        return r
      }
    `)).toThrow(rebindError);
  });
  it('on a name from an enclosing branch → compile error', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      @test = (c Boolean) -> {
        if c { r Integer = 2 }
        r Integer = 5
        return r
      }
    `)).toThrow(rebindError);
  });
  it('a local of an assigned function on an outer name → compile error', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      r = 5
      @test = {
        r = 2
        return r
      }
    `)).toThrow(rebindError);
  });
  it('a block in a function binding that function\'s param → compile error', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      r *Integer = 1
      @test = (r Integer) -> {
        r <- 2
        return r
      }
    `)).toThrow(/cannot set 'r'/i);
  });
  it('allows a name of its own, and rebinding it', () => {
    expect(() => compileSource(`
      @test = (c Boolean) -> {
        r = 5
        if c {
          s Integer = 3
          s = s + 1
          return s
        }
        return r
      }
    `)).not.toThrow();
  });
  it('allows the same name in separate branches', () => {
    expect(() => compileSource(`
      @test = (c Boolean) -> {
        if c {
          r = 2
          return r
        } else {
          r = 3
          return r
        }
      }
    `)).not.toThrow();
  });
  it('allows a key that matches a name bound after the function', () => {
    expect(() => compileSource(`
      @test = {
        f = (a Integer) -> {
          y Integer = a + 1
          return x: y
        }
        :x = f(5)
        return :x
      }
    `)).not.toThrow();
  });

  it('if without else assigned to non-nullable type → compile error', () => {
    expect(() => compileSource(`
      @test = () -->
        result Integer = if (true) 42 as Integer
        return :result
      end @test
    `)).toThrow(/if without else can return null/i);
  });

  it('mismatched branch types → compile error', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      @f = (row Integer, last Integer) -> {
        x Integer = if row == last 0 else row + 1
        return x
      }
    `)).toThrow(parenRule);
  });

  it('`return` doesn\'t end it', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> {
        if a > 10 return "big"
        return "small"
      }
    `)).toThrow(parenRule);
  });

  it('a write on the same line doesn\'t end it, even after one name', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @f! = (b Boolean) -> {
        if b n <- 1
        return n
      }
    `)).toThrow(parenRule);
  });

  it('a label exit doesn\'t end it', () => {
    expect(() => compileSource(`
      @f = {
        catch #done {
          if true #done
        }
        return 1
      }
    `)).toThrow(parenRule);
  });

  it('a group that opens it ends it', () => {
    expect(() => compileSource(`
      @f = (a Integer, b Integer, c Integer) -> {
        x Integer = if (a + b) * 2 > c 1 else 0
        return x
      }
    `)).toThrow();
  });
});

describe('if — parens around the condition', () => {
  const script = `
    @inline = (a Integer, b Integer) -> {
      x Integer = if (a + b) 1 else 0
      y Integer = if (a > b) (a - b) else (b - a)
      return (x, y)
    }
    @block = (a Integer, b Integer) -> {
      x Integer = if (a + b) * 2 > 10 { 1 } else { 0 }
      y Integer = if a > b { 1 } else { 0 }
      return (x, y)
    }
    n *Integer = 0
    @nextLine! = (a Integer) -> {
      if a > 10
        n <- 1
      if (a > 20)
        n <- 2
      return n
    }
    @early = (a Integer) -> {
      if (a > 10) return "big"
      if (a > 0) return "positive"
      else return "non-positive"
    }
    @last = (a Integer) -> {
      if (a > 10) "big" else if (a > 0) "positive" else "non-positive"
    }
    @told! = (a Integer) : Text -> {
      n <- a
      if (a > 0) "set" else "zero"
    }
  `;

  it('an inline condition in parens; the group ends it, so a paren value follows', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2, 5], 'inline'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', re: [1, 3], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a `{` ends it: parens or not, and a group can open a longer condition', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4, 2], 'block'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', re: [1, 1], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a branch on the next line: the line break ends the condition, parens or not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[15], 'nextLine!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[25], 'nextLine!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('an early return: if (c) return v, else return v', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[11], 'early'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['big'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[3], 'early'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['positive'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: [[0], 'early'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: ['non-positive'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a value on the condition\'s line, as a body\'s last line: the if\'s value, as with braces', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[11], 'last'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['big'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[3], 'last'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['positive'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: [[0], 'last'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: ['non-positive'], ty: ['Text'], to: 'c' } },
      { input: { id: '4', op: [[2], 'told!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', re: ['set'], ty: ['Text'], to: 'c' } },
    );
  });
});

// An early return is `if (c) return v`. `-> v` after an `if` is not a form on any
// path, so it never leaves the function.
describe('if — `-> v` is not a return', () => {
  it('in a handler body', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> {
        if (a > 10) -> "big"
        return "small"
      }
    `)).toThrow();
  });

  it('after else', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> {
        if (a > 10) return "big" else -> "small"
        return "x"
      }
    `)).toThrow();
  });

  it('in a lineal body', () => {
    expect(() => compileSource(`
      @f = (
        a Integer
      ) -->
        if (a > 10) -> "big"
        return "small"
      end @f
    `)).toThrow();
  });

  it('in a while body', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
      C = *(a Integer) -> {
        if (a > 10) -> "big"
        @get = () -> a
      }
      @f = () -> C(1).get()
    `)).toThrow();
  });

  it('in an if used as a value', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> {
        x Text = if (a > 10) -> "big" else "small"
        return x
      }
    `)).toThrow();
  });

  it('before a write', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @f! = (a Integer) -> {
        if (a > 10) -> n <- 1
        return n
      }
    `)).toThrow();
  });

  it('in a clause body', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> {
        r Text = a |> [
          (x Integer) -> {
            if (x > 10) -> "big"
            "small"
          }
        ]
        return r
      }
    `)).toThrow();
  });
});

// An `if` used as a value gives a value from each branch; leaving the function is
// the statement `if (c) return v`.
describe('if — a return in an if used as a value', () => {
  it('is an error', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> {
        x Text = if (a > 10) return "big" else "small"
        return x
      }
    `)).toThrow("A branch of an 'if' used as a value can't return: write 'if (c) return v' as its own statement");
  });

  it('is an error beside a write', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @g! = (a Integer) -> {
        x Integer = if (a > 10) return 7 else (n <- 2)
        return x
      }
    `)).toThrow("A branch of an 'if' used as a value can't return");
  });

  it('is an error nested in a braced branch', () => {
    expect(() => compileSource(`
      @f = (a Integer, b Boolean) -> {
        x Integer = if (a > 10) {
          if (b) return 1
          2
        } else 3
        return x
      }
    `)).toThrow("A branch of an 'if' used as a value can't return");
  });

  it('a statement if, an else-if chain and a nested function may return', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> {
        if (a > 10) return "big" else if (a > 5) return "mid"
        g = (k Integer) -> {
          y Integer = if (k > 0) k else 0
          return y
        }
        return "small"
      }
    `)).not.toThrow();
  });
});

// A branch's body is checked as a function body is, with the names around it.
describe('if — a branch body is checked', () => {
  it('a bind in a branch of an if used as a value', () => {
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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
    expect(() => compileSource(`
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

  it('a well-typed branch compiles', () => {
    expect(() => compileSource(`
      @f = (n Integer) -> {
        r Integer = if (n > 0) {
          t Integer = n
          t + 1
        } else { 2 }
        return r
      }
    `)).not.toThrow();
  });
});

// An `if` whose branches are `null` and a value is a value of their union.
describe('if — a branch of null beside a value', () => {
  const script = `
    orNull = (k Text) -> if k == "" { null } else { k }
    @go = (k Text) -> {
      r Text | null = orNull(k)
      return r
    }
  `;

  it('gives the value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['x'], 'go'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['x'], ty: ['Text'], to: 'c' } },
    );
  });

  it('gives null', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[''], 'go'], ty: [['Text']], from: 'c' } },
      { output: { id: '2', re: [null], ty: ['null'], to: 'c' } },
    );
  });
});
