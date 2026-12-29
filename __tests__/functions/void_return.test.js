import { expectBehavior } from '../helpers.js';

describe('void return — runtime', () => {
  const script = String.raw`
    \ void return — public functions, an empty lineal body

    @linealHeaderEmpty = () -->
    end @linealHeaderEmpty

    \ void return — public functions, () as tail value
    \ delimited body, implicit () tail

    @delimImplicit = () -> { () }

    \ delimited body, explicit return ()

    @delimExplicit = () -> { return () }

    \ delimited body, explicit return () (again: once the no-space ->() form)

    @delimTight = () -> { return () }

    \ single-line inline -> ()

    @inlineArrow = () -> ()

    \ lineal body, implicit () tail

    @linealImplicit = () -->
      ()
    end @linealImplicit

    \ an early return () and a tail one

    @guarded = (c Boolean) -->
      if c { return () }
      return ()
    end @guarded

    \ lineal body, explicit return ()

    @linealExplicit = () -->
      return ()
    end @linealExplicit

    \ lineal body, explicit return () (again: once the tight ->() form)

    @linealTight = () -->
      return ()
    end @linealTight

    \ empty braces where a body stands: an empty body, as () is

    @emptyBraces = () -> {}
    @bareBraces = {}
    @commentBraces = () -> { \\ nothing yet \\ }

    \ a lone if written last is no value: () on every path

    @loneEmpty = { if (false) {} }
    @loneBind = (c Boolean) -> {
      if (c) { x = 1 }
    }
    @loneValue = () -> { if (false) 123 }

    \ a class's function ending on a lone if, its () forwarded

    Box = () -> *{
      @lone = (k Boolean) -> {
        if (k) { x = 1 }
      }
    }
    @boxLone = {
      b = Box()
      return b.lone(true)
    }

    \ a lone if written last that returns replies there; falling through, ()

    n *Integer = 0
    @retOne = (c Boolean) -> { if (c) { return 1 } }
    @retTwo = (c Boolean) -> {
      if (c) { return 1 }
      if (n == 0) { return 2 }
    }
    @retNamed = (c Boolean) -> { if (c) { return 1, k: 2 } }
    @retBare = (c Boolean) -> { if (c) { return } }
    @guardThenLone = (c Boolean) -> {
      if (c) { return 1 }
      if (n == 0) { 5 }
    }
    retPrivate = (c Boolean) -> { if (c) { return 1 } }
    @viaPrivate = (c Boolean) -> { return retPrivate(c) }
    Ret = () -> *{
      @one = (c Boolean) -> { if (c) { return 1 } }
    }
    @viaClass = (c Boolean) -> {
      r = Ret()
      return r.one(c)
    }

    \ a lambda's body ends as a function's: () past a lone if, its returns replied

    @lambdaLone = (c Boolean) -> {
      f = (k Boolean) -> { if (k) { 5 } }
      return f(c)
    }
    @lambdaRet = (c Boolean) -> {
      f = (k Boolean) -> { if (k) { return 5 } }
      return f(c)
    }

    \ an over as a statement takes a function replying ()

    m *Integer = 0
    @overLone! = {
      over([1, 2]) (a Integer) -> { if (a == 2) { m <- m + a } }
      return m
    }
    @overEmpty = {
      over([1, 2]) (a Integer) -> {}
      return 1
    }

    \ a lambda's declared Map types its empty braces

    takeMap = (t Map[Text, Integer]) -> t
    @lambdaMap = {
      f = () : Map[Text, Integer] -> {}
      return f()
    }
    @lambdaMapInline = { return takeMap((() : Map[Text, Integer] -> {})()) }

    \ an over ending an unused body is unused: an unused over's lambda, a statement if's branch

    k *Integer = 0
    @overCell! = {
      over([1, 2]) (a Integer) -> { over([10, 20]) (b Integer) -> { k <- k + b } }
      return k
    }
    @overLocal = {
      j *Integer = 0
      over([1, 2]) (a Integer) -> { over([10, 20]) (b Integer) -> { j <- j + b } }
      return j
    }
    @overNestedIf = {
      j *Integer = 0
      over([1, 2]) (a Integer) -> { over([10, 20]) (b Integer) -> { if (a == 1) { j <- j + b } } }
      return j
    }
    @overBranch = (c Boolean) -> {
      j *Integer = 0
      if (c) { over([1, 2]) (a Integer) -> { if (a == 2) { j <- j + a } } } else { j <- 9 }
      return j
    }
    @overDeep = {
      j *Integer = 0
      over([1, 2]) (a Integer) -> { if (a == 1) { over([10, 20]) (b Integer) -> { if (b == 10) { j <- j + b } } } }
      return j
    }
    w *Integer = 0
    @overLast! = { over([1, 2]) (a Integer) -> { over([10, 20]) (b Integer) -> { if (a == 1) { w <- w + b } } } }
    @wv = { return w }

    \ an else-if chain with no final else is a lone if

    @elseIfRet = (c Boolean) -> { if (c) { return 1 } else if (k == 0) { return 2 } }
    @elseIfVal = (c Boolean) -> { if (c) { 1 } else if (k == 0) { 2 } }
    @elseIfLambda = (c Boolean) -> {
      f = (d Boolean) -> { if (d) { return 1 } else if (k == 1) { return 2 } }
      return f(c)
    }
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Void-returning public functions — wire form is `re: []` (empty positional reply).
  // Two surface forms produce it:
  //   (a) an empty lineal body
  //   (b) the empty tuple value `()`   (as the tail, or with `return`)
  // Both yield the unassignable type `()`.
  // ═══════════════════════════════════════════════════════════════════════════════

  it('void return — public functions, empty body — an empty lineal body replies re: []', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'linealHeaderEmpty', fr: 'c' } },
      { output: { id: '2', re: [], to: 'c' } },
    );
  });

  it('void return — public functions, () as tail value — delimited body, implicit () tail', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'delimImplicit', fr: 'c' } },
      { output: { id: '1', re: [], to: 'c' } },
    );
  });

  it('void return — public functions, () as tail value — delimited body, explicit -> ()', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'delimExplicit', fr: 'c' } },
      { output: { id: '2', re: [], to: 'c' } },
    );
  });

  it('void return — public functions, () as tail value — delimited body, ->() no space', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'delimTight', fr: 'c' } },
      { output: { id: '3', re: [], to: 'c' } },
    );
  });

  it('void return — public functions, () as tail value — single-line inline -> ()', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'inlineArrow', fr: 'c' } },
      { output: { id: '4', re: [], to: 'c' } },
    );
  });

  it('void return — public functions, () as tail value — lineal body, implicit () tail', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'linealImplicit', fr: 'c' } },
      { output: { id: '5', re: [], to: 'c' } },
    );
  });

  it('void return — an early return () replies as the tail one does', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: { guarded: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '8', re: [], to: 'c' } },
      { input: { id: '9', op: { guarded: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '9', re: [], to: 'c' } },
    );
  });

  it('void return — public functions, () as tail value — lineal body, explicit -> ()', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'linealExplicit', fr: 'c' } },
      { output: { id: '6', re: [], to: 'c' } },
    );
  });

  it('empty braces as a body reply re: [], as () does', async () => {
    await expectBehavior(script,
      { input: { id: '10', op: 'emptyBraces', fr: 'c' } },
      { output: { id: '10', re: [], to: 'c' } },
      { input: { id: '11', op: 'bareBraces', fr: 'c' } },
      { output: { id: '11', re: [], to: 'c' } },
      { input: { id: '12', op: 'commentBraces', fr: 'c' } },
      { output: { id: '12', re: [], to: 'c' } },
    );
  });

  it('a lone if written last replies re: [], whether its branch runs or not', async () => {
    await expectBehavior(script,
      { input: { id: '13', op: 'loneEmpty', fr: 'c' } },
      { output: { id: '13', re: [], to: 'c' } },
      { input: { id: '14', op: { loneBind: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '14', re: [], to: 'c' } },
      { input: { id: '15', op: { loneBind: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '15', re: [], to: 'c' } },
      { input: { id: '16', op: 'loneValue', fr: 'c' } },
      { output: { id: '16', re: [], to: 'c' } },
    );
  });

  it("a class's function ending on a lone if replies re: [], forwarded as it comes", async () => {
    await expectBehavior(script,
      { input: { id: '17', op: 'boxLone', fr: 'c' } },
      { output: { id: '17', re: [], to: 'c' } },
    );
  });

  it('a lone if written last replies its return where it returns, and () falling through', async () => {
    await expectBehavior(script,
      { input: { id: '18', op: { retOne: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '18', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '19', op: { retOne: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '19', re: [], to: 'c' } },
      { input: { id: '20', op: { retTwo: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '20', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '21', op: { retNamed: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '21', re: [1, { k: 2 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '22', op: { retBare: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '22', re: [], to: 'c' } },
      { input: { id: '23', op: { guardThenLone: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '23', re: [], to: 'c' } },
    );
  });

  it("the same in a private function, and in a class's, forwarded", async () => {
    await expectBehavior(script,
      { input: { id: '24', op: { viaPrivate: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '24', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '25', op: { viaPrivate: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '25', re: [], to: 'c' } },
      { input: { id: '26', op: { viaClass: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '26', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '27', op: { viaClass: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '27', re: [], to: 'c' } },
    );
  });

  it("a lambda ending on a lone if replies (), or its return", async () => {
    await expectBehavior(script,
      { input: { id: '28', op: { lambdaLone: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '28', re: [], to: 'c' } },
      { input: { id: '29', op: { lambdaRet: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '29', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '30', op: { lambdaRet: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '30', re: [], to: 'c' } },
    );
  });

  it('an over as a statement runs a function replying (), past a lone if or empty', async () => {
    await expectBehavior(script,
      { input: { id: '31', op: 'overLone!', fr: 'c' } },
      { output: { id: '31', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '32', op: 'overEmpty', fr: 'c' } },
      { output: { id: '32', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it("a lambda's declared Map types its empty braces: bound, and called where it's written", async () => {
    await expectBehavior(script,
      { input: { id: '33', op: 'lambdaMap', fr: 'c' } },
      { output: { id: '33', re: [], ty: ['%t', 'Map'], to: 'c' } },
      { input: { id: '34', op: 'lambdaMapInline', fr: 'c' } },
      { output: { id: '34', re: [], ty: ['%t', 'Map'], to: 'c' } },
    );
  });

  it("an over ending an unused body runs for its effects: an unused over's lambda, a statement if's branch, at any depth", async () => {
    await expectBehavior(script,
      { input: { id: '35', op: 'overCell!', fr: 'c' } },
      { output: { id: '35', re: 60, ty: 'Integer', to: 'c' } },
      { input: { id: '36', op: 'overLocal', fr: 'c' } },
      { output: { id: '36', re: 60, ty: 'Integer', to: 'c' } },
      { input: { id: '37', op: 'overNestedIf', fr: 'c' } },
      { output: { id: '37', re: 30, ty: 'Integer', to: 'c' } },
      { input: { id: '38', op: { overBranch: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '38', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '39', op: { overBranch: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '39', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '40', op: 'overDeep', fr: 'c' } },
      { output: { id: '40', re: 10, ty: 'Integer', to: 'c' } },
      { input: { id: '41', op: 'overLast!', fr: 'c' } },
      { output: { id: '41', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '42', op: 'wv', fr: 'c' } },
      { output: { id: '42', re: 30, ty: 'Integer', to: 'c' } },
    );
  });

  it("an else-if chain with no final else replies its returns, and () falling through: a function's, a lambda's", async () => {
    await expectBehavior(script,
      { input: { id: '43', op: { elseIfRet: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '43', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '44', op: { elseIfVal: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '44', re: [], to: 'c' } },
      { input: { id: '45', op: { elseIfLambda: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '45', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '46', op: { elseIfLambda: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '46', re: [], to: 'c' } },
    );
  });

  it('void return — public functions, () as tail value — lineal body, ->() no space', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'linealTight', fr: 'c' } },
      { output: { id: '7', re: [], to: 'c' } },
    );
  });

});

describe('void return — private functions, () as tail value', () => {
  // Inline (lambda) forms — lambdas declared inside the handler body.
  const lambdaScript = `
    @callDelimImplicit = () -->
      fn = () -> { () }
      fn()
      return ack: "ok"
    end @callDelimImplicit

    @callDelimExplicit = () -->
      fn = () -> { return () }
      fn()
      return ack: "ok"
    end @callDelimExplicit

    @callInlineArrow = () -->
      fn = () -> ()
      fn()
      return ack: "ok"
    end @callInlineArrow
  `;

  // Lineal-form private functions are declared at top level (not nested inside
  // a handler — that would promote them to top level and conflict).
  const linealScript = `
    voidImplicit = () -->
      ()
    end voidImplicit

    voidExplicit = () -->
      return ()
    end voidExplicit

    voidTight = () -->
      return ()
    end voidTight
  `;

  it('lambda { () } — implicit tail', async () => {
    await expectBehavior(lambdaScript,
      { input: { id: '1', op: 'callDelimImplicit', fr: 'c' } },
      { output: { id: '1', ty: { ack: 'Text' }, re: { ack: 'ok' }, to: 'c' } },
    );
  });

  it('lambda { return () } — explicit return', async () => {
    await expectBehavior(lambdaScript,
      { input: { id: '2', op: 'callDelimExplicit', fr: 'c' } },
      { output: { id: '2', ty: { ack: 'Text' }, re: { ack: 'ok' }, to: 'c' } },
    );
  });

  it('lambda () -> () — single-line', async () => {
    await expectBehavior(lambdaScript,
      { input: { id: '3', op: 'callInlineArrow', fr: 'c' } },
      { output: { id: '3', ty: { ack: 'Text' }, re: { ack: 'ok' }, to: 'c' } },
    );
  });

  it('lineal fn — implicit () tail', async () => {
    await expectBehavior(linealScript,
      { input: { id: '4', test: { op: '~voidImplicit' }, fr: 't' } },
      { output: { id: '4', re: [], to: 't' } },
    );
  });

  it('lineal fn — explicit -> ()', async () => {
    await expectBehavior(linealScript,
      { input: { id: '5', test: { op: '~voidExplicit' }, fr: 't' } },
      { output: { id: '5', re: [], to: 't' } },
    );
  });

  it('lineal fn — ->() tight', async () => {
    await expectBehavior(linealScript,
      { input: { id: '6', test: { op: '~voidTight' }, fr: 't' } },
      { output: { id: '6', re: [], to: 't' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile errors — `()` is the unassignable type. Binding it must fail.
// ═══════════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════════
// The literal `()` is the empty tuple, a value (notes/overloads-are-tuples-2026-12-15.md):
// a void function's reply is no value, and `()` is. A bind or an operator of another
// type refuses it, as it refuses any tuple. A tuple alone in a call's parens is its args.
// ═══════════════════════════════════════════════════════════════════════════════

