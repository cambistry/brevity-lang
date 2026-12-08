import { expectBehavior } from '../helpers.js';

describe('trailing block', () => {
  const script = String.raw`
    \ helpers

    double = (
      n Integer
      f (Integer) -> (Integer)
    ) -->
      return f(n)
    end double

    test = (
      x Integer
      label: Text
      c (Integer) -> (Integer)
    ) -->
      return c(x)
    end test

    both = (
      f (Integer) -> (Integer)
      g (Integer) -> (Integer)
    ) -->
      return f(g(1))
    end both

    both2 = (
      f (Integer) -> (Integer)
      g (Integer) -> (Integer)
    ) -->
      return f(g(2))
    end both2

    \ public functions

    @singleBlock = () -->
      result Integer = double(5) (x Integer) -> { x * 2 }
      return :result
    end @singleBlock

    @argsAndBlock = () -->
      result Integer = test(3, label: "hi") (n Integer) -> { n + 1 }
      return :result
    end @argsAndBlock

    @inlineLocal = () -->
      apply = (n Integer, f (Integer) -> (Integer)) -> { r Integer = f(n) }
      result Integer = apply(7) (x Integer) -> { x * 3 }
      return :result
    end @inlineLocal

    @twoInline = () -->
      result Integer = both() (x Integer) -> { x + 1 } (x Integer) -> { x * 10 }
      return :result
    end @twoInline

    @twoMultiLine = () -->
      result Integer = both2()
        (x Integer) -> { x + 5 }
        (x Integer) -> { x * 3 }
      return :result
    end @twoMultiLine

    \ trailing blocks on the next line, in a lineal body

    @spaciousSingle = () -->
      result Integer = double(5)
        (x Integer) -> {
          return x * 2
        }
      return :result
    end @spaciousSingle

    @spaciousArgs = () -->
      result Integer = test(3, label: "hi")
        (n Integer) -> {
          return n + 1
        }
      return :result
    end @spaciousArgs

    @spaciousTwo = () -->
      result Integer = both2()
        (x Integer) -> {
          return x + 5
        }
        (x Integer) -> {
          return x * 3
        }
      return :result
    end @spaciousTwo
  `;

  it('single trailing block appended as positional function arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'singleBlock', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('regular args + named arg + trailing block', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'argsAndBlock', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 4 }], to: 'c' } },
    );
  });

  it('inline trailing block on a local function', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'inlineLocal', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 21 }], to: 'c' } },
    );
  });

  it('two trailing blocks appended in order', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'twoInline', from: 'c' } },
      { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 11 }], to: 'c' } },
    );
  });

  it('two trailing blocks on subsequent lines', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'twoMultiLine', from: 'c' } },
      { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 11 }], to: 'c' } },
    );
  });

  it('a trailing block on the next line, in a lineal body — single', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'spaciousSingle', from: 'c' } },
      { output: { id: '6', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('a trailing block on the next line, in a lineal body — with regular args', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'spaciousArgs', from: 'c' } },
      { output: { id: '7', 'ty': [{ result: 'Integer' }], re: [{ result: 4 }], to: 'c' } },
    );
  });

  it('a trailing block on the next line, in a lineal body — two blocks', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'spaciousTwo', from: 'c' } },
      { output: { id: '8', 'ty': [{ result: 'Integer' }], re: [{ result: 11 }], to: 'c' } },
    );
  });
});
