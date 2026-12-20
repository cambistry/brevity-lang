import { expectBehavior, compileSource } from '../helpers.js';

// An overload as a value is typed by its clauses' profiles, in order; a call through it takes the
// first clause its args fit. A tuple of functions, called, tries its slots in order; taken apart,
// it's its slots (notes/overloads-are-tuples-2026-12-15.md, "Tuples of functions as values").
describe('an overload as a value, and a tuple of functions', () => {
  const script = `
    f = (n Integer) -> "n"
    f << (s Text) -> 2
    g = (s Text) -> "t"
    k = (
      0 -> "zero"
      (a Integer, b Integer) -> "two"
      else -> "other"
    )
    apply = (h (Text) -> (Integer), s Text) -> h(s)
    both = (&f, &g)
    @ref = () -> &f
    @through = (n Integer, s Text) -> {
      h = &f
      return h(n), h(s), apply(&h, s), apply(&f, s)
    }
    @either = (v Integer | Text) -> {
      h = &f
      r Text | Integer = h(v)
      return r
    }
    @tuple = (n Integer, s Text) -> {
      h = (&f, &g)
      return h(n), h(s)
    }
    @slots = (n Integer, s Text) -> {
      h = (&k, &g, (b Boolean) -> n)
      return h(0), h(n, n), h(s), h(true)
    }
    @parts = (n Integer) -> {
      h = (&g, &k)
      a, b = h
      return a("x"), b(n)
    }
    @fileTuple = (n Integer, s Text) -> {
      return both(n), both(s)
    }
    t (Integer) -> (Text) = (0 -> "z", else -> "o")
    u (Integer) -> (Text) = (0 -> "z", (m Integer) -> "a")
    @typed = (n Integer) -> {
      v (Integer) -> (Text) = (0 -> "z", else -> "o")
      w (Integer) -> (Text) = ((m Integer) -> "a", else -> "o")
      return t(n), u(n), v(n), w(n)
    }
    c *(Integer) -> (Text) = (0 -> "z", else -> "o")
    @cell = (n Integer) -> {
      d *(Integer) -> (Text) = ((m Integer) -> "a", else -> "o")
      return c(n), d(n)
    }
    @swap! = { c <- (0 -> "y", else -> "x") }
    lc *(Integer) -> (Text) = (n Integer) -> "a"
    @lambdaCell = (n Integer) -> {
      ld *(Integer) -> (Integer) = (m Integer) -> m + n
      return lc(n), ld(1)
    }
    @lambdaSwap! = { lc <- (m Integer) -> "z" }
    term Hf(fn: () -> (Integer))
    Bx = *() -> {
      e *(Integer) -> (Text) = (n Integer) -> "e"
      bh *Hf = Hf(fn: () -> 9)
      @run = (n Integer) -> e(n)
      @runTerm = { return bh.fn() }
      @swap! = (k Integer) -> { e <- (n Integer) -> "w" }
    }
    @viaClass = (n Integer) -> { return Bx().run(n), Bx().runTerm() }
    @viaClassSwapped = (n Integer) -> {
      b = Bx()
      b.swap!(1)
      return b.run(n)
    }
    @group = { return (0 -> "z", (s Text) -> s) }
    @held = {
      h = (0 -> "z", (s Text) -> s)
      r = &h
      return r
    }
  `;

  it('its tag carries every clause\'s profile', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ref', fr: 'c' } },
      { output: { id: '1', re: '#<:~f>', ty: ['%f', { args: ['Integer'], re: ['Text'], writes: false }, { args: ['Text'], re: ['Integer'], writes: false }], to: 'c' } },
    );
  });

  it('called, the first clause its args fit answers, typed as it replies; passed where a clause fits', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { through: [5, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: ['n', 2, 2, 2], ty: ['Text', 'Integer', 'Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { either: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'n', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { either: 'a' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a tuple of functions, called, tries its slots in order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tuple: [5, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: ['n', 2], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { slots: [5, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '2', re: ['zero', 'two', 'other', 'other'], ty: ['Text', 'Text', 'Text', 'Text'], to: 'c' } },
      { input: { id: '3', op: { fileTuple: [5, 'a'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '3', re: ['n', 2], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });

  it('bound to a function-typed name, a group is checked as a param\'s arg is, and called by its clauses', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { typed: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['z', 'z', 'z', 'a'], ty: ['Text', 'Text', 'Text', 'Text'], to: 'c' } },
      { input: { id: '2', op: { typed: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: ['o', 'a', 'o', 'a'], ty: ['Text', 'Text', 'Text', 'Text'], to: 'c' } },
    );
  });

  it('a cell holds a lambda, one reading its function\'s names, and a lambda set into it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lambdaCell: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['a', 6], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'lambdaSwap!', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: { lambdaCell: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: ['z', 6], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });

  it('a class\'s cell holds its own lambda, beside the file\'s, and one written to it; a term\'s lambda in a class\'s cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaClass: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['e', 9], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { viaClassSwapped: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'w', ty: 'Text', to: 'c' } },
    );
  });

  it('a cell holds a group, and a group set into it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { cell: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['z', 'a'], ty: ['Text', 'Text'], to: 'c' } },
      { input: { id: '2', op: { cell: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: ['o', 'a'], ty: ['Text', 'Text'], to: 'c' } },
      { input: { id: '3', op: 'swap!', fr: 'c' } },
      { output: { id: '3', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '4', op: { cell: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: ['y', 'a'], ty: ['Text', 'Text'], to: 'c' } },
    );
  });

  it('a group\'s value is a lambda where it\'s written, its address that lambda\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'group', fr: 'c' } },
      { output: { id: '1', re: '#<:group:@0>', ty: ['%f', { args: ['Integer'], re: ['Text'], writes: false }, { args: ['Text'], re: ['Text'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'held', fr: 'c' } },
      { output: { id: '2', re: '#<:held:@0>', ty: ['%f', { args: ['Integer'], re: ['Text'], writes: false }, { args: ['Text'], re: ['Text'], writes: false }], to: 'c' } },
    );
  });

  it('taken apart, a tuple of functions is its slots', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { parts: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['t', 'other'], ty: ['Text', 'Text'], to: 'c' } },
    );
  });
});

describe('an overload as a value — compile errors', () => {
  it('bound to a function-typed name, a group has a clause that takes and gives the type', () => {
    expect(() => compileSource(`
      f (Integer) -> (Text) = (0 -> 1, else -> 2)
    `)).toThrow("'f' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Integer), (...Anything) -> (Integer)");
  });

  it('in a body too', () => {
    expect(() => compileSource(`
      @go = (n Integer) -> {
        k (Integer) -> (Text) = ((s Text) -> "a", (t Text, u Text) -> "b")
        return k(n)
      }
    `)).toThrow("'k' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Text) -> (Text), (Text, Text) -> (Text)");
  });

  it('at file level, each clause is checked against the type, a value head\'s too', () => {
    expect(() => compileSource(`
      f (Text) -> (Text) = (0 -> "z", (n Integer) -> "n")
      @go = (n Integer) -> f(n)
    `)).toThrow("'f' is declared (Text) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Text)");
  });

  it('in a body, the same', () => {
    expect(() => compileSource(`
      @go = (n Integer) -> {
        f (Text) -> (Text) = (0 -> "z", (m Integer) -> "n")
        return f(n)
      }
    `)).toThrow("'f' is declared (Text) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Text)");
  });

  it('a cell\'s group, at file level and in a body, is checked against its type', () => {
    expect(() => compileSource(`
      c *(Integer) -> (Text) = (0 -> 1, else -> 2)
      @go = (n Integer) -> c(n)
    `)).toThrow("'c' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Integer), (...Anything) -> (Integer)");
  });

  it('a cell\'s function in a body too', () => {
    expect(() => compileSource(`
      @go = (n Integer) -> {
        c *(Integer) -> (Text) = (m Integer) -> 1
        return c(n)
      }
    `)).toThrow("'c' is declared (Integer) -> (Text), and this function is (Integer) -> (Integer)");
  });

  it('is passed for a function type only where one of its clauses takes its args', () => {
    expect(() => compileSource(`
      f = (n Integer) -> "n"
      f << (s Text) -> 2
      apply = (h (Boolean) -> (Integer), b Boolean) -> h(b)
      @go = (b Boolean) -> apply(&f, b)
    `)).toThrow("'apply()' positional arg 1: '((Integer) -> (Text), (Text) -> (Integer))' is not assignable to '(Boolean) -> (Integer)'");
  });

  it('is passed for a function type only where that clause gives what it gives', () => {
    expect(() => compileSource(`
      f = (n Integer) -> "n"
      apply = (h (Integer) -> (Integer), n Integer) -> h(n)
      @go = (n Integer) -> apply(&f, n)
    `)).toThrow("'apply()' positional arg 1: '(Integer) -> (Text)' is not assignable to '(Integer) -> (Integer)'");
  });
});
