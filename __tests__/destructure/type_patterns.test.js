import { expectBehavior, compileSource } from '../helpers.js';

// A type applied to a pattern, `Point(x, y)`, opens a value of that type: in a param's type slot,
// the param's name (if written) binds the whole value; on a bind's left, the same
// (notes/type-patterns-2026-12-06.md). `_` and `...` as in any destructure; `=` in a param is
// its default.
describe('type patterns', () => {
  const script = `
    term Point(Integer, Integer) {
      @product = (Point(a, b)) -> a * b
      @area = Point(a, b) -> a * b
    }
    term Label(Text, size: Integer = 1)
    term Raw(Text) {
      @raw = (Raw(r)) -> r
      as Text = (Raw(r)) -> "<#{r}>"
    }
    Counter = *() -->
      @get = () -> 2
      @limit *Integer = 5
      @raise! = () -> {
        @limit <- @limit + 1
        return 0
      }
    end Counter
    origin = Point(0, 0)
    near = (p Point(x, y) = origin) -> x + y
    count! = (c Counter(:get, :limit, :raise!)) : Integer -> {
      before Integer = limit
      r Integer = raise!()
      return before * 100 + limit * 10 + get() + r
    }
    plain = (c Counter) -> {
      get: got, :limit = c
      return got() + limit
    }
    sum = (Point(x, y)) -> x + y
    both = (p Point(x, y)) -> {
      whole Integer = if p == Point(x, y) { 100 } else { 0 }
      return whole + x * 10 + y
    }
    first = (p Point(x, _)) -> x
    lead = (p Point(x, ...)) -> x
    sized = (Label(t, size: s)) -> "#{t}:#{s}"
    @sum = (a Integer, b Integer) -> sum(Point(a, b))
    @both = (a Integer, b Integer) -> both(Point(a, b))
    @first = (a Integer, b Integer) -> first(Point(a, b)) + lead(Point(a, b)) + Point.product(Point(a, b))
    @sized = (t Text) -> sized(Label(t, size: 3))
    @near = (a Integer) -> near() + near(Point(a, a))
    @raw = (t Text) -> {
      v = Raw(t)
      shown Text = v as Text
      return "#{Raw.raw(v)}#{shown}"
    }
    @count! = () : Integer -> count!(Counter())
    @plain = () -> plain(Counter())
    @bound = (a Integer, b Integer) -> {
      p = Point(a, b)
      Point(x, y) = p
      return x - y
    }
    lone = Point(x, y) -> x * 10 + y
    @lone = (a Integer, b Integer) -> lone(Point(a, b)) + Point.area(Point(a, b))
    @opened = Point(x, y) -> x - y
    @split = Point(x, y) -> {
      s Integer = x + y
      return s * 2
    }
    @mapped = (a Integer) -> {
      ps List[Point] = [Point(a, 1), Point(a, 2)]
      ns List[Integer] = List.map(ps) Point(x, y) -> x + y
      return ns
    }
  `;

  it('in a param: the fields alone, the whole beside them, _ and ...', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3, 4], 'sum'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[3, 4], 'both'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '2', re: [134], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: [[3, 4], 'first'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '3', re: [18], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a named field, and on a bind\'s left', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['a'], 'sized'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['a:3'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: [[9, 4], 'bound'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '3', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });

  // A lone type pattern takes no parens, as a lone name doesn't: `Point(x, y) -> …`.
  it('a lone pattern without parens: bound, a type\'s own, a public function\'s, and a trailing lambda\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3, 4], 'lone'], ty: [['Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', re: [46], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[[9, 4]], 'opened'], ty: [[':Point']], from: 'c' } },
      { output: { id: '2', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: [[[3, 4]], 'split'], ty: [[':Point']], from: 'c' } },
      { output: { id: '3', re: [14], ty: ['Integer'], to: 'c' } },
      { input: { id: '4', op: [[2], 'mapped'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', re: [[3, 4]], ty: [['%t', 'List', ['Integer']]], to: 'c' } },
    );
  });

  it('with a default, in a type\'s own function, and an actor\'s keys', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2], 'near'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [4], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [['a'], 'raw'], ty: [['Text']], from: 'c' } },
      { output: { id: '2', re: ['a<a>'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: 'count!', from: 'c' } },
      { output: { id: '3', re: [562], ty: ['Integer'], to: 'c' } },
      { input: { id: '4', op: 'plain', from: 'c' } },
      { output: { id: '4', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('type patterns refuse', () => {
  it('a value of another type', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      term Size(Integer, Integer)
      @f = (a Integer) -> {
        s = Size(a, a)
        Point(x, y) = s
        return x
      }
    `)).toThrow("'Point(x, y) = s' opens a Point: 's' is a Size");
  });

  it('a positional name on an actor, which opens by its named keys', () => {
    expect(() => compileSource(`
      Counter = *() -->
        @get = () -> 2
      end Counter
      f = (c Counter(g)) -> 1
      @h = () -> f(Counter())
    `)).toThrow("'Counter(g)': an actor opens by its named keys, ':name' or 'key: name', and 'c' is a Counter");
  });

  it('a lone pattern beside other params without its parens', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      f = Point(x, y), n -> x + n
      @g = () -> f(Point(1, 2), 3)
    `)).toThrow();
  });

  it('a pattern with more names than the type has fields', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      f = (Point(x, y, z)) -> x
      @g = () -> f(Point(1, 2))
    `)).toThrow("Arity mismatch: 'Point' has 2 positional fields, and the pattern 'Point(x, y, z)' takes 3");
  });
});
