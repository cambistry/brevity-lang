import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// over with trailing block and function references
// ═══════════════════════════════════════════════════════════════════════════════

describe('over — all forms', () => {
  const script = String.raw`
    \ helpers

    double = (
      n Integer
    ) -->
      return (n * 2) as Integer
    end double

    increment = (
      n Integer
    ) -->
      return (n + 1) as Integer
    end increment

    square = (
      num Integer
    ) -->
      sq Integer = num * num
      return (result: sq as Integer)
    end square

    \ inline trailing block

    @mapAddOne = () -->
      nums List[Integer] = [1, 2, 3]
      result List[Integer] = over(nums) (item Integer) -> { item + 1 }
      return :result
    end @mapAddOne

    @identityText = () -->
      words List[Text] = ["hello", "world"]
      result List[Text] = over(words) (w Text) -> { w }
      return :result
    end @identityText

    @untypedBody = () -->
      nums List[Integer] = [10, 20]
      result List = over(nums) (item) -> { item }
      return :result
    end @untypedBody

    @emptyList = () -->
      nums List[Integer] = []
      result List[Integer] = over(nums) (item Integer) -> { item + 1 }
      return :result
    end @emptyList

    @fnCallInBody = () -->
      nums List[Integer] = [3, 4]
      result List[Integer] = over(nums) (item Integer) -> {
        result: sq Integer = square(item)
        sq
      }
      return :result
    end @fnCallInBody

    \ function reference forms

    @refParen = () -->
      nums List[Integer] = [1, 2, 3]
      result List[Integer] = over(nums, &double)
      return :result
    end @refParen

    @refNoParen = () -->
      nums List[Integer] = [10, 20, 30]
      result List[Integer] = over nums, &increment
      return :result
    end @refNoParen

    @localRefParen = () -->
      triple = (n Integer) ->  n * 3 as Integer
      nums List[Integer] = [1, 2, 3]
      result List[Integer] = over(nums, &triple)
      return :result
    end @localRefParen

    @localRefNoParen = () -->
      negate = (n Integer) ->  0 - n as Integer
      nums List[Integer] = [5, 10, 15]
      result List[Integer] = over nums, &negate
      return :result
    end @localRefNoParen

    \ a trailing block on the next line, in a lineal body

    @spaciousParen = () -->
      nums List[Integer] = [1, 2, 3]
      result List[Integer] = over(nums)
        (item Integer) -> {
          return item + 1 as Integer
        }
      return :result
    end @spaciousParen

    @spaciousNoParen = () -->
      nums List[Integer] = [10, 20, 30]
      result List[Integer] = over nums
        (item Integer) -> {
          return item * 2 as Integer
        }
      return :result
    end @spaciousNoParen

    @statementsFirst = () -->
      nums List[Integer] = [1, 2, 3]
      result List[Integer] = over(nums) (item Integer) -> {
        doubled Integer = item * 2
        return doubled + 1
      }
      return :result
    end @statementsFirst
  `;

  it('maps integers: adds 1 to each element', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapAddOne', from: 'c' } },
      { output: { id: '1', 'ty': { result: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { result: [2, 3, 4] }, to: 'c' } },
    );
  });

  it('identity map over texts', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'identityText', from: 'c' } },
      { output: { id: '2', 'ty': { result: ['%t', 'List', ['Text', 'Text']] }, re: { result: ['hello', 'world'] }, to: 'c' } },
    );
  });

  it('untyped fn body → ty emits the List form', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'untypedBody', from: 'c' } },
      { output: expect.objectContaining({ 'ty': { result: ['%t', 'List', ['Integer', 'Integer']] }, re: { result: [10, 20] } }) },
    );
  });

  it('over empty list → result is []', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'emptyList', from: 'c' } },
      { output: expect.objectContaining({ re: { result: [] } }) },
    );
  });

  it('function call inside fn body', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'fnCallInBody', from: 'c' } },
      { output: { id: '5', 'ty': { result: ['%t', 'List', ['Integer', 'Integer']] }, re: { result: [9, 16] }, to: 'c' } },
    );
  });

  it('over(list, &fn) — with parens', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'refParen', from: 'c' } },
      { output: { id: '6', 'ty': { result: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { result: [2, 4, 6] }, to: 'c' } },
    );
  });

  it('over list, &fn — without parens', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'refNoParen', from: 'c' } },
      { output: { id: '7', 'ty': { result: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { result: [11, 21, 31] }, to: 'c' } },
    );
  });

  it('over(list, &localFn) — local function reference', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'localRefParen', from: 'c' } },
      { output: { id: '8', 'ty': { result: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { result: [3, 6, 9] }, to: 'c' } },
    );
  });

  it('over list, &localFn — local without parens', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: 'localRefNoParen', from: 'c' } },
      { output: { id: '9', 'ty': { result: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { result: [-5, -10, -15] }, to: 'c' } },
    );
  });

  it('over(nums), a trailing block on the next line — with parens', async () => {
    await expectBehavior(script,
      { input: { id: '10', op: 'spaciousParen', from: 'c' } },
      { output: { id: '10', 'ty': { result: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { result: [2, 3, 4] }, to: 'c' } },
    );
  });

  it('over nums, a trailing block on the next line — without parens', async () => {
    await expectBehavior(script,
      { input: { id: '11', op: 'spaciousNoParen', from: 'c' } },
      { output: { id: '11', 'ty': { result: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { result: [20, 40, 60] }, to: 'c' } },
    );
  });

  it('a function with statements before its `return`', async () => {
    await expectBehavior(script,
      { input: { id: '12', op: 'statementsFirst', from: 'c' } },
      { output: { id: '12', 'ty': { result: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { result: [3, 5, 7] }, to: 'c' } },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile errors + todo
// ═══════════════════════════════════════════════════════════════════════════════

describe('over — compile errors', () => {
  it('bare function name without & throws', () => {
    expect(() => compileSource(`
      @test = () -->
        triple = (n Integer) ->  n * 3
        nums List[Integer] = [1, 2, 3]
        result List[Integer] = over(nums, triple)
        return :result
      end @test
    `)).toThrow(/use &triple/);
  });

  // `over`, `reduce` and `List.sort(xs) fn` go through a List.
  it('over a value known not to be a List', () => {
    expect(() => compileSource(`
      @f = (n Integer) -> {
        r List[Integer] = over(n) (i Integer) -> { i }
        return r
      }
    `)).toThrow("'over' goes through a List, got Integer");
  });

  it('reduce of a value known not to be a List', () => {
    expect(() => compileSource(`
      @g = (n Integer) -> {
        r List[Integer] = reduce([], n) (acc List[Integer], i Integer) -> { List.append(acc, i) }
        return r
      }
    `)).toThrow("'reduce' goes through a List, got Integer");
  });

  it('List.sort of a value known not to be a List', () => {
    expect(() => compileSource(`
      @h = (t Text) -> {
        r List[Text] = List.sort(t) (a Text) -> { a }
        return r
      }
    `)).toThrow("'List.sort' goes through a List, got Text");
  });

  it('a List that may be null is a List', () => {
    expect(() => compileSource(`
      @ok = (xs List[Integer] | null) -> {
        r List[Integer] | null = over(xs) (i Integer) -> { i }
        return r
      }
    `)).not.toThrow();
  });
});

describe('over — standalone', () => {
  const script = `
    total *Integer = 0

    @sumAll! = () -->
      nums List[Integer] = [1, 2, 3]
      over(nums) (item Integer) -> { total <- total + item }
      return :total
    end @sumAll!
  `;

  it('standalone over (side-effect only) mutates actor state', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sumAll!', from: 'c' } },
      { output: { id: '1', 'ty': { total: 'Integer' }, re: { total: 6 }, to: 'c' } },
    );
  });
});
