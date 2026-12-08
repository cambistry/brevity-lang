import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Top-level variable declaration and binding
// ═══════════════════════════════════════════════════════════════════════════════

describe('top-scope locals — compilation', () => {
  it('single line typed, no assignment', () => {
    expect(() => compileSource('a Integer\n')).not.toThrow();
    expect(() => compileSource('a Text\n')).not.toThrow();
    expect(() => compileSource('a Boolean\n')).not.toThrow();
    expect(() => compileSource('a List\n')).not.toThrow();
  });

  it('single line typed with assignment', () => {
    expect(() => compileSource('a Integer = 123\n')).not.toThrow();
    expect(() => compileSource('a Text = "abc"\n')).not.toThrow();
    expect(() => compileSource('a Boolean = true\n')).not.toThrow();
    expect(() => compileSource('a List = []\n')).not.toThrow();
  });

  it('single line with type call', () => {
    expect(() => compileSource('a = Integer(123)\n')).not.toThrow();
    expect(() => compileSource('a = Text("abc")\n')).not.toThrow();
    expect(() => compileSource('a = Boolean(true)\n')).not.toThrow();
    expect(() => compileSource('a = List([])\n')).not.toThrow();
  });
});

describe('locals — runtime', () => {
  const script = String.raw`
    \ locals — declaration and binding
      @typedInt = { x Integer = 42; return :x }
      @typedText = { msg Text = "hello"; return :msg }

      @rebind = () -->
        x Integer = 1
        x = 2
        x = 3
        return :x
      end @rebind

      @exprBind = () -->
        a Integer = 3
        b Integer = 4
        c Integer = a + b
        return :c
      end @exprBind

    \ locals — child scope read access
      @lambdaRead = () -->
        x Integer = 10
        fn = { x }
        result Integer = fn()
        return :result
      end @lambdaRead

      @lambdaReadParam = () -->
        offset Integer = 100
        fn = (n Integer) ->  offset + n
        result Integer = fn(5)
        return :result
      end @lambdaReadParam

      @ifRead = () -->
        x Integer = 42
        result Integer = if (true) x else 0
        return :result
      end @ifRead

    \ locals — nested lambda
      @nestedRead = () -->
        x Integer = 7
        outer = (a Integer) -> {
          inner = { x + a }
          r Integer = inner()
        }
        result Integer = outer(3)
        return :result
      end @nestedRead

    \ locals — header arg access
      @echoNamed = (
        n: Integer
      ) -->
        return :n
      end @echoNamed

      @doubleArg = (
        n: Integer
      ) -->
        result Integer = n * 2
        return :result
      end @doubleArg

      @argInLambda = (
        offset: Integer
      ) -->
        fn = (x Integer) ->  offset + x
        result Integer = fn(10)
        return :result
      end @argInLambda

      @multiArg = (
        a: Integer
        b: Integer
      ) -->
        return sum: a + b
      end @multiArg

    \ locals — nested lambda with header arg
      @argNested = (
        seed: Integer
      ) -->
        fn = {
          inner = (x Integer) ->  seed + x
          r Integer = inner(1)
        }
        result Integer = fn()
        return :result
      end @argNested
  `;

  it('locals — declaration and binding — typed integer declaration', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedInt', from: 'c' } },
      { output: { id: '1', 'ty': [{ x: 'Integer' }], re: [{ x: 42 }], to: 'c' } },
    );
  });

  it('locals — declaration and binding — typed text declaration', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'typedText', from: 'c' } },
      { output: { id: '2', 'ty': [{ msg: 'Text' }], re: [{ msg: 'hello' }], to: 'c' } },
    );
  });

  it('locals — declaration and binding — rebinding within same scope', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'rebind', from: 'c' } },
      { output: { id: '3', 'ty': [{ x: 'Integer' }], re: [{ x: 3 }], to: 'c' } },
    );
  });

  it('locals — declaration and binding — expression binding from other locals', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'exprBind', from: 'c' } },
      { output: { id: '4', 'ty': [{ c: 'Integer' }], re: [{ c: 7 }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Read access from child scopes
  // ═══════════════════════════════════════════════════════════════════════════════

  it('locals — child scope read access — lambda reads outer local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambdaRead', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('locals — child scope read access — lambda reads outer local and adds param', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'lambdaReadParam', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 105 }], to: 'c' } },
    );
  });

  it('locals — child scope read access — if-branch reads outer local', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'ifRead', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Nested lambda (grandparent scope capture)
  // ═══════════════════════════════════════════════════════════════════════════════

  it('locals — nested lambda — nested lambda reads grandparent scope', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nestedRead', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Header arg access
  // ═══════════════════════════════════════════════════════════════════════════════

  it('locals — header arg access — direct return of header arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ n: 42 }], 'echoNamed'], 'ty': [[{ n: 'Integer' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ n: 'Integer' }], re: [{ n: 42 }], to: 'c' } },
    );
  });

  it('locals — header arg access — header arg used in expression', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[{ n: 7 }], 'doubleArg'], 'ty': [[{ n: 'Integer' }]], from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 14 }], to: 'c' } },
    );
  });

  it('locals — header arg access — header arg read from lambda', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[{ offset: 100 }], 'argInLambda'], 'ty': [[{ offset: 'Integer' }]], from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 110 }], to: 'c' } },
    );
  });

  it('locals — header arg access — multiple header args in expression', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[{ a: 3, b: 4 }], 'multiArg'], 'ty': [[{ a: 'Integer', b: 'Integer' }]], from: 'c' } },
      { output: { id: '4', 'ty': [{ sum: 'Integer' }], re: [{ sum: 7 }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Nested lambda with header arg capture
  // ═══════════════════════════════════════════════════════════════════════════════

  it('locals — nested lambda with header arg — header arg read from nested lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ seed: 50 }], 'argNested'], 'ty': [[{ seed: 'Integer' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 51 }], to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// @ identifiers — public bindings: functions OR constants
// ═══════════════════════════════════════════════════════════════════════════════

describe('locals — @ identifiers accept literal constants', () => {
  // Previously these rejected non-function values. Public constants
  // (@name = <literal|type call>) are now valid — see
  // __tests__/values/constants.test.js for runtime behavior.

  it('@x = 42 is a valid public constant', () => {
    expect(() => compileSource('@x = 42\n')).not.toThrow();
  });

  it('@x = "hello" is a valid public constant', () => {
    expect(() => compileSource('@x = "hello"\n')).not.toThrow();
  });

  it('@x = [1, 2, 3] is a valid public constant', () => {
    expect(() => compileSource('@x = [1, 2, 3]\n')).not.toThrow();
  });

  it('@x = true is a valid public constant', () => {
    expect(() => compileSource('@x = true\n')).not.toThrow();
  });

  it('@x = () -> 42 is a valid public function', () => {
    expect(() => compileSource('@x = () -> 42\n')).not.toThrow();
  });

  it('@x = { 42 } is a valid public function', () => {
    expect(() => compileSource('@x = { 42 }\n')).not.toThrow();
  });

  it('@x = (a) ->  a is a valid public function (with typed params)', () => {
    expect(() => compileSource('@x = (a: Integer) -> :a\n')).not.toThrow();
  });
});
