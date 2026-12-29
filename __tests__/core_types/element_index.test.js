import { expectBehavior } from '../helpers.js';

// `over`'s function takes the element and, as a second param, its index from 0; a
// function of one param takes the element alone. `List.map`, `filter` and `find` are
// `over`, so theirs take it too; `reduce`'s is its third, after the seed and the element.
describe('a function given the element\'s index', () => {
  const script = `
    @overs = () -> {
      xs List[Text] = ["a", "b", "c"]
      v List[Text] = over(xs) (x Text, i Integer) -> "#{i}#{x}"
      return v
    }
    @inStep = () -> {
      xs List[Integer] = [1, 2, 3]
      ys List[Integer] = [10, 20, 30]
      v List[Integer] = over(xs) (x, i) -> {
        y Integer = List.at(ys, i) as Integer
        x + y
      }
      return v
    }
    @mapped = (k Integer) -> {
      xs List[Integer] = [5, 6, 7]
      v List[Integer] = List.map(xs) (x, i) -> { x * i + k }
      return v
    }
    @filtered = () -> {
      xs List[Text] = ["a", "b", "c", "d"]
      v List[Text] = List.filter(xs) (x, i) -> { i % 2 == 0 }
      f Text | null = List.find(xs) (x, i) -> { i > 1 }
      return v: v, f: f
    }
    @reduced = () -> {
      xs List[Integer] = [5, 6, 7]
      v Integer = reduce 0, xs (acc, x, i) -> acc + x * i
      w Integer | null = reduce xs (acc, x, i) -> acc + x * i
      return v: v, w: w
    }
    plus = (x Integer, i Integer) -> x + i
    @byRef = () -> {
      xs List[Integer] = [10, 20]
      step = (acc Integer, x Integer, i Integer) -> acc + x * i
      v List[Integer] = over(xs, &plus)
      w Integer = reduce(0, xs, &step)
      return v: v, w: w
    }
    viaParam = (f (Integer, Integer) -> (Integer), g (Integer, Integer, Integer) -> (Integer)) -> {
      xs List[Integer] = [10, 20]
      v List[Integer] = over(xs, &f)
      w Integer = reduce(0, xs, &g)
      return v: v, w: w
    }
    @byParam = () -> {
      step = (acc Integer, x Integer, i Integer) -> acc + x * i
      return ...viaParam(&plus, &step)
    }
    weigh = (acc Integer, x Integer, i Integer) -> acc + x * i
    fp (Integer, Integer) -> (Integer) = &plus
    fw (Integer, Integer, Integer) -> (Integer) = &weigh
    @byCell = () -> {
      xs List[Integer] = [10, 20]
      v List[Integer] = over(xs, &fp)
      w Integer = reduce(0, xs, &fw)
      return v: v, w: w
    }
    total *Integer = 0
    @tally! = () -> {
      over([5, 6, 7]) (x, i) -> { total <- total + x * i }
      return total
    }
    C = () -> *{
      @pairs = (xs List[Text]) -> {
        v List[Text] = over(xs) (x, i) -> "#{x}#{i}"
        return v
      }
    }
    c = C()
    @inClass = () -> {
      v List[Text] = c.pairs(["p", "q"])
      return v
    }
  `;

  it('over: the element and its index, typed or not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'overs', fr: 'c' } },
      { output: { id: '1', re: ['0a', '1b', '2c'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c' } },
      { input: { id: '2', op: 'inStep', fr: 'c' } },
      { output: { id: '2', re: [11, 22, 33], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });

  it('List.map, filter and find', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { mapped: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [1, 7, 15], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'filtered', fr: 'c' } },
      { output: { id: '2', re: { v: ['a', 'c'], f: 'c' }, ty: { v: ['%t', 'List', ['Text', 'Text']], f: 'Text' }, to: 'c' } },
    );
  });

  it('reduce: the index after the element, from 1 when the first element is the seed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reduced', fr: 'c' } },
      { output: { id: '1', re: { v: 20, w: 25 }, ty: { v: 'Integer', w: 'Integer' }, to: 'c' } },
    );
  });

  it('a function by reference: the actor\'s, or a local one', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byRef', fr: 'c' } },
      { output: { id: '1', re: { v: [10, 21], w: 20 }, ty: { v: ['%t', 'List', ['Integer', 'Integer']], w: 'Integer' }, to: 'c' } },
    );
  });

  // A function param is given the index as its type says, as the actor's and a local are.
  it('a function param, by reference', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byParam', fr: 'c' } },
      { output: { id: '1', re: { v: [10, 21], w: 20 }, ty: { v: ['%t', 'List', ['Integer', 'Integer']], w: 'Integer' }, to: 'c' } },
    );
  });

  // A file's cell holding a function, as a param does.
  it("a file's cell, by reference", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byCell', fr: 'c' } },
      { output: { id: '1', re: { v: [10, 21], w: 20 }, ty: { v: ['%t', 'List', ['Integer', 'Integer']], w: 'Integer' }, to: 'c' } },
    );
  });

  it('over as a statement, and in a class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tally!', fr: 'c' } },
      { output: { id: '1', re: 20, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inClass', fr: 'c' } },
      { output: { id: '2', re: ['p0', 'q1'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });
});

