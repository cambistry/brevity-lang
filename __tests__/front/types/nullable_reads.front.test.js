import { compileTree, functionIn, printContract } from '../helpers.js';

describe('a nullable read — used as a value', () => {
  it('bound to a type without null', () => {
    expect(() => compileTree(`
      @f = (xs List[Integer], k Integer) -> {
        v Integer = List.at(xs, k)
        return v
      }
    `)).toThrow("Cannot bind 'v Integer' to a value that may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('bound untyped, it carries its null to the next bind', () => {
    expect(() => compileTree(`
      @f = (xs List[Integer]) -> {
        v = List.first(xs)
        w Integer = v
        return w
      }
    `)).toThrow("Cannot bind 'w Integer' to a value that may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('an operand', () => {
    expect(() => compileTree(`
      @f = (xs List[Integer], k Integer) -> {
        n Integer = xs[k] + 1
        return n
      }
    `)).toThrow("'+' takes a value, and this one may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('an arg for a param without null', () => {
    expect(() => compileTree(`
      g = (n Integer) -> n
      @f = (xs List[Integer]) -> {
        n Integer = g(List.last(xs))
        return n
      }
    `)).toThrow("'g()' positional arg 1 takes Integer, and this value may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it("a built-in's operand", () => {
    expect(() => compileTree(`
      @f = (ts List[Text]) -> Text.size(List.first(ts))
    `)).toThrow("'Text.size' takes a value, and this one may be null (Text | null): assert it with 'as Text', or give a default with '??'");
  });

  it('a field read through it', () => {
    expect(() => compileTree(`
      term P(a: Text)
      @f = (ps List[P]) -> {
        a Text = List.first(ps).a
        return a
      }
    `)).toThrow("A call or field read through a value that may be null (P | null): assert it with 'as P', or give a default with '??'");
  });

  it("a cell's write", () => {
    expect(() => compileTree(`
      n *Integer = 0
      @f! = (xs List[Integer]) -> { n <- List.first(xs) }
    `)).toThrow("Cannot write 'n *Integer' a value that may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('put in a List[T]', () => {
    expect(() => compileTree(`
      @f = (xs List[Integer], ys List[Integer]) -> {
        zs List[Integer] = List.append(ys, List.first(xs))
        return zs
      }
    `)).toThrow("A List[Integer] holds no null, and this value may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('a read of a List[Anything] may miss: Anything?', () => {
    for (const read of ['List.first(xs)', 'List.last(xs)', 'List.at(xs, 0)', 'xs[0]']) {
      expect(() => compileTree(`
        @f = (xs List[Anything]) -> {
          x Anything = ${read}
          return x
        }
      `)).toThrow("Cannot bind 'x Anything' to a value that may be null (Anything | null): assert it with 'as Anything', or give a default with '??'");
    }
  });

  it('a null in a List[T]', () => {
    expect(() => compileTree(`
      @f = () -> {
        xs List[Integer] = [1, null]
        return xs
      }
    `)).toThrow('A List[Integer] holds no null: give a value, or make it a List[Integer?]');
  });
});

describe('a read of a List[Anything], taken where its null fits', () => {
  const tree = compileTree(`
    @f = (xs List[Anything]) -> {
      a Anything? = List.first(xs)
      b Anything = List.last(xs) as Anything
      c Anything = xs[0] ?? 0
      return List.size([a, b, c])
    }
  `);

  it('as Anything?, by as, or by ??', () => {
    const body = functionIn(tree, '@f').body;
    expect(['a', 'b', 'c'].map(n => printContract(body.find(st => st.name === n)))).toEqual([
      'a Anything | null declared', 'b Anything declared', 'c Anything declared',
    ]);
  });
});
