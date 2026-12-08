import { expectBehavior } from '../helpers.js';

describe('ephemeral process actors', () => {
  const script = `
    @noArg = () -->
      :greeting Text = Greeter().hello()
      return :greeting
    end @noArg

    @methodArg = () -->
      :result Integer = MathActor().double(5)
      return :result
    end @methodArg

    @initArg = () -->
      :value Integer = Counter(42).get()
      return :value
    end @initArg

    @multiInit = () -->
      :sum Integer = Pair(3, 7).total()
      return :sum
    end @multiInit

    @initAndMethod = () -->
      :result Integer = Accumulator(10).add(5)
      return :result
    end @initAndMethod

    Greeter = *() -->
      @hello = () -->
        return greeting: "hi" as Text
      end @hello
    end Greeter

    MathActor = *() -->
      @double = (
        n Integer
      ) -->
        return result: (n * 2) as Integer
      end @double
    end MathActor

    Counter = *(
        seed Integer
    ) -->
      value *Integer = seed

      @get = () -->
        return value: value as Integer
      end @get
    end Counter

    Pair = *(
        a Integer
        b Integer
    ) -->
      @total = () -->
        return sum: (a + b) as Integer
      end @total
    end Pair

    Accumulator = *(
        start Integer
    ) -->
      value *Integer = start

      @add = (
        n Integer
      ) -->
        return result: value + n as Integer
      end @add
    end Accumulator
  `;

  it('no-arg ephemeral — inline construct and call', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'noArg', from: 'c' } }, { output: { id: '1', 'ty': [{ greeting: 'Text' }], re: [{ greeting: 'hi' }], to: 'c' } });
  });

  it('ephemeral with positional arg to method', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'methodArg', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } });
  });

  it('ephemeral with class arg — read back via accessor', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'initArg', from: 'c' } }, { output: { id: '3', 'ty': [{ value: 'Integer' }], re: [{ value: 42 }], to: 'c' } });
  });

  it('ephemeral with multiple class args', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'multiInit', from: 'c' } }, { output: { id: '4', 'ty': [{ sum: 'Integer' }], re: [{ sum: 10 }], to: 'c' } });
  });

  it('ephemeral with class arg and method arg', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'initAndMethod', from: 'c' } }, { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 15 }], to: 'c' } });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Ephemeral with optional class args
// ═══════════════════════════════════════════════════════════════════════════════

describe('ephemeral process — optional class args', () => {
  const script = `
    @withArg = () -->
      :value Integer = Counter(42).get()
      return :value
    end @withArg

    @withDefault = () -->
      :value Integer = Counter().get()
      return :value
    end @withDefault

    @partialArgs = () -->
      :sum Integer = Pair(3).total()
      return :sum
    end @partialArgs

    Counter = *(
        seed Integer = 0
    ) -->
      value *Integer = seed

      @get = () -->
        return value: value as Integer
      end @get
    end Counter

    Pair = *(
        a Integer
        b Integer = 10
    ) -->
      @total = () -->
        return sum: (a + b) as Integer
      end @total
    end Pair
  `;

  it('ephemeral with provided class arg', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'withArg', from: 'c' } }, { output: { id: '1', 'ty': [{ value: 'Integer' }], re: [{ value: 42 }], to: 'c' } });
  });

  it('ephemeral with default class arg', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'withDefault', from: 'c' } }, { output: { id: '2', 'ty': [{ value: 'Integer' }], re: [{ value: 0 }], to: 'c' } });
  });

  it('ephemeral with partial args — default fills in', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'partialArgs', from: 'c' } }, { output: { id: '3', 'ty': [{ sum: 'Integer' }], re: [{ sum: 13 }], to: 'c' } });
  });
});
