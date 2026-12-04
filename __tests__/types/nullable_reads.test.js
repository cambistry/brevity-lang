import { expectBehavior, compileSource } from '../helpers.js';

// A read that can miss is nullable: `List.at`, `List.first`, `List.last`, `find` and `xs[k]` on a
// `List[T]` give `T?`, as on a `List[T?]`. A `T?` used as a `T` is a compile error; `as T`
// asserts it present, checked at run time, `??` gives a default, and a guard narrows a name.
// `#{}` of a null is the empty string. See notes/nullable-reads-2026-12-04.md.

describe('a nullable read — at run time', () => {
  const script = `
    xs *List[Integer] = [10, 20]
    ms *List[Integer?] = [1, null]
    @at = (k Integer) -> {
      v = List.at(xs, k) as Integer
      return v
    }
    @orZero = (k Integer) -> {
      v = xs[k] ?? 0
      return v + 1
    }
    @guarded = (k Integer) -> {
      v = List.at(xs, k)
      if v == null { return 0 }
      return v + 1
    }
    @maybe = (k Integer) -> {
      v = List.at(ms, k)
      return v
    }
    @shown = (k Integer) -> "<#{List.at(ms, k)}>"
  `;

  it('as T replies the element, and fails on a missing one', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'at'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [20], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[5], 'at'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', ex: { at: 'as Integer: got null' }, to: 'c' } },
    );
  });

  it('?? gives the default, and a guard narrows the name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'orZero'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [11], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[5], 'orZero'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [1], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: [[1], 'guarded'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [21], ty: ['Integer'], to: 'c' } },
      { input: { id: '4', op: [[5], 'guarded'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', re: [0], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a List[T?] gives its null element as a missing one', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'maybe'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[1], 'maybe'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [null], ty: ['null'], to: 'c' } },
      { input: { id: '3', op: [[7], 'maybe'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [null], ty: ['null'], to: 'c' } },
    );
  });

  it('#{} of a null is the empty string', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'shown'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['<1>'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[1], 'shown'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['<>'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('a nullable read — used as a value', () => {
  it('bound to a type without null', () => {
    expect(() => compileSource(`
      @f = (xs List[Integer], k Integer) -> {
        v Integer = List.at(xs, k)
        return v
      }
    `)).toThrow("Cannot bind 'v Integer' to a value that may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('bound untyped, it carries its null to the next bind', () => {
    expect(() => compileSource(`
      @f = (xs List[Integer]) -> {
        v = List.first(xs)
        w Integer = v
        return w
      }
    `)).toThrow("Cannot bind 'w Integer' to a value that may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('an operand', () => {
    expect(() => compileSource(`
      @f = (xs List[Integer], k Integer) -> {
        n Integer = xs[k] + 1
        return n
      }
    `)).toThrow("'+' takes a value, and this one may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('an arg for a param without null', () => {
    expect(() => compileSource(`
      g = (n Integer) -> n
      @f = (xs List[Integer]) -> {
        n Integer = g(List.last(xs))
        return n
      }
    `)).toThrow("'g()' positional arg 1 takes Integer, and this value may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it("a built-in's operand", () => {
    expect(() => compileSource(`
      @f = (ts List[Text]) -> Text.size(List.first(ts))
    `)).toThrow("'Text.size' takes a value, and this one may be null (Text | null): assert it with 'as Text', or give a default with '??'");
  });

  it('a field read through it', () => {
    expect(() => compileSource(`
      type P(a: Text)
      @f = (ps List[P]) -> {
        a Text = List.first(ps).a
        return a
      }
    `)).toThrow("A call or field read through a value that may be null (P | null): assert it with 'as P', or give a default with '??'");
  });

  it("a cell's write", () => {
    expect(() => compileSource(`
      n *Integer = 0
      @f! = (xs List[Integer]) -> { n <- List.first(xs) }
    `)).toThrow("Cannot write 'n *Integer' a value that may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('put in a List[T]', () => {
    expect(() => compileSource(`
      @f = (xs List[Integer], ys List[Integer]) -> {
        zs List[Integer] = List.append(ys, List.first(xs))
        return zs
      }
    `)).toThrow("A List[Integer] holds no null, and this value may be null (Integer | null): assert it with 'as Integer', or give a default with '??'");
  });

  it('a null in a List[T]', () => {
    expect(() => compileSource(`
      @f = () -> {
        xs List[Integer] = [1, null]
        return xs
      }
    `)).toThrow('A List[Integer] holds no null: give a value, or make it a List[Integer?]');
  });

  it('a guard before the use narrows it', () => {
    expect(() => compileSource(`
      g = (n Integer) -> n
      @f = (xs List[Integer]) -> {
        v = List.first(xs)
        if (not v) { return 0 }
        w Integer = g(v)
        return w
      }
    `)).not.toThrow();
  });
});
