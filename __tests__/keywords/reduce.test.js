import { expectBehavior, compileSource } from '../helpers.js';

describe('reduce', () => {
  const script = String.raw`
    add = (
      acc Integer
      item Integer
    ) -->
      return acc + item as Integer
    end add

    @sumWithInit = () -->
      nums List[Integer] = [1, 2, 3, 4]
      result Integer = reduce(0, nums, &add)
      return :result
    end @sumWithInit

    @productBlock = () -->
      nums List[Integer] = [2, 3, 4]
      result Integer = reduce(1, nums) (acc Integer, item Integer) -> { acc * item }
      return :result
    end @productBlock

    @sumNoInit = () -->
      nums List[Integer] = [10, 20, 30]
      result Integer | null = reduce(nums, &add)
      return :result
    end @sumNoInit

    @sumBlockNoInit = () -->
      nums List[Integer] = [10, 20, 30]
      result Integer | null = reduce(nums) (acc Integer, item Integer) -> { acc + item }
      return :result
    end @sumBlockNoInit

    @singleElement = () -->
      nums List[Integer] = [42]
      result Integer | null = reduce(nums) (acc Integer, item Integer) -> { acc + item }
      return :result
    end @singleElement

    @emptyList = () -->
      nums List[Integer] = []
      result Integer | null = reduce(nums) (acc Integer, item Integer) -> { acc + item }
      return :result
    end @emptyList

    @seededEmpty = () -->
      nums List[Integer] = []
      s Integer = List.sum(nums)
      r Integer = reduce(5, nums) (acc Integer, item Integer) -> acc + item
      return sum: s, seeded: r
    end @seededEmpty

    @noParenInit = () -->
      nums List[Integer] = [5, 5, 5]
      result Integer = reduce 0, nums, &add
      return :result
    end @noParenInit

    @noParenNoInit = () -->
      nums List[Integer] = [7, 8]
      result Integer | null = reduce nums, &add
      return :result
    end @noParenNoInit

    \ a trailing block on the next line, in a lineal body

    @spaciousWithInit = () -->
      nums List[Integer] = [2, 3, 4]
      result Integer = reduce(1, nums)
        (acc Integer, item Integer) -> {
          return acc * item as Integer
        }
      return :result
    end @spaciousWithInit

    @spaciousNoInit = () -->
      nums List[Integer] = [10, 20, 30]
      result Integer | null = reduce(nums)
        (acc Integer, item Integer) -> {
          return acc + item as Integer
        }
      return :result
    end @spaciousNoInit

    @spaciousNoParenInit = () -->
      nums List[Integer] = [1, 2, 3, 4]
      result Integer = reduce 0, nums
        (acc Integer, item Integer) -> {
          return acc + item as Integer
        }
      return :result
    end @spaciousNoParenInit

    @statementsFirst = () -->
      nums List[Integer] = [1, 2, 3]
      result Integer = reduce(0, nums) (acc Integer, item Integer) -> {
        doubled Integer = item * 2
        return acc + doubled
      }
      return :result
    end @statementsFirst
  `;

  it('reduce(0, nums, &add) sums with initial', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sumWithInit', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('reduce(1, nums) (acc, item) block computes product', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'productBlock', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 24 }], to: 'c' } },
    );
  });

  it('reduce(nums, &add) sums without initial', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'sumNoInit', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 60 }], to: 'c' } },
    );
  });

  it('reduce(nums) trailing block sums without initial', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'sumBlockNoInit', from: 'c' } },
      { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 60 }], to: 'c' } },
    );
  });

  it('reduce on single-element list returns the element', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'singleElement', from: 'c' } },
      { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('reduce on empty list returns null', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'emptyList', from: 'c' } },
      { output: { id: '6', 'ty': [{ result: 'null' }], re: [{ result: null }], to: 'c' } },
    );
  });

  it('reduce with an initial value on an empty list returns the initial value', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'seededEmpty', from: 'c' } },
      { output: { id: '6', 'ty': [{ sum: 'Integer', seeded: 'Integer' }], re: [{ sum: 0, seeded: 5 }], to: 'c' } },
    );
  });

  it('reduce 0, nums, &add — no parens with initial', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'noParenInit', from: 'c' } },
      { output: { id: '7', 'ty': [{ result: 'Integer' }], re: [{ result: 15 }], to: 'c' } },
    );
  });

  it('reduce nums, &add — no parens no initial', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'noParenNoInit', from: 'c' } },
      { output: { id: '8', 'ty': [{ result: 'Integer' }], re: [{ result: 15 }], to: 'c' } },
    );
  });

  it('reduce(1, nums), a trailing block on the next line — product with initial', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: 'spaciousWithInit', from: 'c' } },
      { output: { id: '9', 'ty': [{ result: 'Integer' }], re: [{ result: 24 }], to: 'c' } },
    );
  });

  it('reduce(nums), a trailing block on the next line — sum without initial', async () => {
    await expectBehavior(script,
      { input: { id: '10', op: 'spaciousNoInit', from: 'c' } },
      { output: { id: '10', 'ty': [{ result: 'Integer' }], re: [{ result: 60 }], to: 'c' } },
    );
  });

  it('reduce 0, nums, a trailing block on the next line — no parens with initial', async () => {
    await expectBehavior(script,
      { input: { id: '11', op: 'spaciousNoParenInit', from: 'c' } },
      { output: { id: '11', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });

  it('a function with statements before its `return`', async () => {
    await expectBehavior(script,
      { input: { id: '12', op: 'statementsFirst', from: 'c' } },
      { output: { id: '12', 'ty': [{ result: 'Integer' }], re: [{ result: 12 }], to: 'c' } },
    );
  });
});

// A \`reduce\` replied is typed as its function's reply, with its seed's type; unseeded, the
// element's or null (an empty List's), tagged by the value it gives.
describe('reduce — replied as a value', () => {
  const script = `
    add = (a Integer, x Integer) -> a + x
    @seeded = {
      xs List[Integer] = [1, 2, 3]
      return reduce 0, xs, (a Integer, x Integer) -> a + x
    }
    @unseeded = {
      xs List[Integer] = [1, 2, 3]
      return reduce xs, (a Integer, x Integer) -> a + x
    }
    @empty = {
      xs List[Integer] = []
      return reduce xs, &add
    }
    @named = {
      xs List[Integer] = [1, 2, 3]
      return r: reduce 0, xs, &add
    }
    @whole = {
      xs List[Integer] = [1, 2, 3]
      reduce 0, xs, (a Integer, x Integer) -> a + x
    }
  `;

  it('seeded, and not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'seeded', from: 'c' } },
      { output: { id: '1', re: [6], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'unseeded', from: 'c' } },
      { output: { id: '2', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });

  it('unseeded of an empty List, and by a named function in a named field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'empty', from: 'c' } },
      { output: { id: '1', re: [null], ty: ['null'], to: 'c' } },
      { input: { id: '2', op: 'named', from: 'c' } },
      { output: { id: '2', re: [{ r: 6 }], ty: [{ r: 'Integer' }], to: 'c' } },
    );
  });

  it('as a function\'s last line, its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'whole', from: 'c' } },
      { output: { id: '1', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('reduce — compile errors', () => {
  it('bare function name without & throws', () => {
    expect(() => compileSource(`
      @test = () -->
        sum = (acc Integer, item Integer) -> acc + item
        nums List[Integer] = [1, 2, 3]
        result Integer = reduce(0, nums, sum)
        return :result
      end @test
    `)).toThrow(/use &sum/);
  });

  it('a reduce whose value nothing uses', () => {
    expect(() => compileSource(`
      @f = {
        xs List[Integer] = [1, 2]
        reduce 0, xs, (a Integer, x Integer) -> a + x
        return 1
      }
    `)).toThrow("A 'reduce' whose value is unused");
  });
});
