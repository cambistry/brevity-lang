import { expectBehavior, compileSource } from '../helpers.js';

// A constructor is a function answering a new actor; `*{ … }` is `actor { … }`, an actor made
// where it's evaluated (notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md).

describe('a constructor is a function returning an actor', () => {
  const script = `
    C = (seed Integer) -> *{ @get = { seed } }
    C << (t Text) -> {
      len = Text.size(t)
      *{ @get = { len } }
    }
    @P = (n Integer) -> {
      twice = n * 2
      *{ @get = { twice } }
    }
    D = (seed Integer) -> actor { @get = { seed } }
    E = () -> *{ @get = { 1 } }
    F = (n Integer) -> {
      start = n * 2
      *{ @get = { start } }
    }
    S = *{ @get = { 7 } }

    K = (n Integer) -> *{
      v *Integer = n
      @bump! = { v <- v + 1 }
      @get = { v }
    }

    B = (n Integer) -> *{ @get = { n } } ^ { made *Integer = 0 }
    Sub = B ^ (k Integer) -> *{ super(k + 1) }

    @go = { C(3).get() + D(4).get() + E().get() + F(5).get() + S.get() }

    @two = {
      a = K(1)
      b = K(1)
      a.bump!()
      return a.get() * 10 + b.get()
    }

    @sub = { Sub(4).get() }

    @mix = { @P(2).get() + C("abcd").get() }

    @Q = (n Integer) -> *{ @get = { n } }
    @Q << (t Text) -> {
      len = Text.size(t)
      *{ @get = { len } }
    }
    size = () : Integer -> { return C("ab").get() }
    @clauses = { size() * 10 + @Q("abc").get() }
  `;

  it('each form answers its actor: params, no params, a block body reading its local, and a singleton', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'go', fr: 'c' } }, { output: { id: '1', ty: 'Integer', re: 25, to: 'c' } });
  });

  it('each call makes a new actor', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'two', fr: 'c' } }, { output: { id: '2', ty: 'Integer', re: 21, to: 'c' } });
  });

  it('a subclass over a constructor with a class block', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'sub', fr: 'c' } }, { output: { id: '3', ty: 'Integer', re: 5, to: 'c' } });
  });

  it("a block body's local, read by a public class's actor and an overload clause's", async () => {
    await expectBehavior(script, { input: { id: '4', op: 'mix', fr: 'c' } }, { output: { id: '4', ty: 'Integer', re: 8, to: 'c' } });
  });

  it("an overload clause's local, returned as a declared Integer and read by a public class's clause", async () => {
    await expectBehavior(script, { input: { id: '5', op: 'clauses', fr: 'c' } }, { output: { id: '5', ty: 'Integer', re: 23, to: 'c' } });
  });
});

describe('a constructor is a function returning an actor — compile errors', () => {
  it('a singleton is an actor, not a function', () => {
    expect(() => compileSource(`
      S = *{ @get = { 7 } }
      @go = { S().get() }
    `)).toThrow("'S' is an actor, made where it's bound: it isn't a function, so it isn't called");
  });

  it('an arrow with no params before it', () => {
    expect(() => compileSource(`
      C = -> *{ @get = { 7 } }
      @go = { C().get() }
    `)).toThrow();
  });

  it('the star leading the params', () => {
    expect(() => compileSource(`
      C = *(n Integer) -> { @get = { n } }
      @go = { C(1).get() }
    `)).toThrow();
  });
});
