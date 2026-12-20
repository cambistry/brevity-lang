import { expectBehavior, compileSource } from '../helpers.js';

// A literal where a param goes is a value the clause matches, never a default
// (notes/values-in-params-2026-12-04.md): a call takes the clause only when the arg
// equals it, or one of `"a" | "b"`; else the next clause is tried. A named one binds its
// key as a local; a positional one binds nothing. A default is written with `=`.
describe('a clause that matches a value', () => {
  const script = `
    fact = (0) -> 1
    fact << (n Integer) -> n * fact(n - 1)

    describe = (x Integer, state: "done" | "closed") -> "#{x} #{state}!"
    describe << (x Integer, state: "new") -> {
      y Integer = x + 1
      "#{y} fresh"
    }
    describe << (x Integer, state: Text) -> "#{x} #{state}"

    sign = (true) -> "yes"
    sign << (b Boolean) -> "no"

    @fact = (n Integer) -> {
      v Integer = fact(n)
      return v
    }
    @describe = (x Integer, s Text) -> {
      v Text = describe(x, state: s)
      return v
    }
    @sign = (b Boolean) -> {
      v Text = sign(b)
      return v
    }
    order = (0) -> "zero"
    order << (v Integer | Text) -> "union"
    order << (n Integer) -> "int"

    @order = (n Integer) -> {
      v Text = order(n)
      return v
    }
    @orderText = (t Text) -> {
      v Text = order(t)
      return v
    }
    @status = (state: "done") -> 1
    @status << (state: Text) -> 2
    @only = (k: "a") -> 1
    mixed = (0 -> "z", (n Integer) -> n)
    @mixed = (n Integer) -> mixed(n)
  `;

  it('a positional value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fact: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 120, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { sign: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 'yes', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { sign: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '3', re: 'no', ty: 'Text', to: 'c' } },
    );
  });

  it('a clause between a value clause and the next of its shape is tried in its order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { order: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'zero', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { order: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'union', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { orderText: 'a' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', re: 'union', ty: 'Text', to: 'c' } },
    );
  });

  it('a named value, one of several, its key a local; the clauses tried in order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { describe: [1, 'done'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: '1 done!', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { describe: [1, 'closed'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '2', re: '1 closed!', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { describe: [1, 'new'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '3', re: '2 fresh', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: { describe: [1, 'open'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '4', re: '1 open', ty: 'Text', to: 'c' } },
    );
  });

  it('a public function\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { status: { state: 'done' } }, ty: { state: 'Text' }, fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { status: { state: 'open' } }, ty: { state: 'Text' }, fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('with no clause for another value, a call with one is unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { only: { k: 'a' } }, ty: { k: 'Text' }, fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { only: { k: 'b' } }, ty: { k: 'Text' }, fr: 'c' } },
      { output: { id: '2', ex: { only: 'unhandled' }, to: 'c' } },
    );
  });

  it("folded into the clause after it, its reply and that clause's are both the call's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { mixed: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { mixed: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('a clause that matches a value — its document and errors', () => {
  it('the document shows it as its type', () => {
    const { interface: iface } = compileSource(`
      @status = (state: "done") -> 1
      @status << (state: Text) -> 2
    `);
    expect(iface.service.public.status).toEqual([{ args: [{ state: 'Text' }], re: ['Integer'], writes: false }]);
  });

  it('its values are of one type, and null', () => {
    expect(() => compileSource(`
      f = (k: "a" | 1) -> 1
      @go = () -> { v Integer = f(k: "a"); return v }
    `)).toThrow("A param's values are of one type, and null: here Text and Integer (line 2)");
  });

  it('it takes no default', () => {
    expect(() => compileSource(`
      f = (k: "a" = "b") -> 1
      @go = () -> { v Integer = f(k: "a"); return v }
    `)).toThrow("A param's value is matched, so it takes no default (line 2)");
  });

  it("a written type is checked against both a value clause's reply and the clause it's folded into", () => {
    expect(() => compileSource(`
      f (Integer) -> (Text) = (0 -> "z", (n Integer) -> n)
      @go = (n Integer) -> f(n)
    `)).toThrow("'f' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Text | Integer)");
  });

  it("a value clause's reply is checked against a written type", () => {
    expect(() => compileSource(`
      f (Integer) -> (Text) = (0 -> 5, (n Integer) -> "n")
      @go = (n Integer) -> f(n)
    `)).toThrow("'f' is declared (Integer) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Integer | Text)");
  });

  it("a written type is checked against each branch of an if replied", () => {
    expect(() => compileSource(`
      f (Integer) -> (Text) = (n Integer) -> if (n == 0) "z" else n
      @go = (n Integer) -> f(n)
    `)).toThrow("'f' is declared (Integer) -> (Text), and this function is (Integer) -> (Text | Integer)");
  });

  it('a name typed by the call takes both replies', () => {
    expect(() => compileSource(`
      f = (0 -> "z", (n Integer) -> n)
      @go = (n Integer) -> {
        t Text = f(n)
        return t
      }
    `)).toThrow("Cannot bind 't Text' to 'f()' — it can return Text | Integer. Annotate 't Text | Integer', or coerce: 't Text = f() as Text'");
  });

  it('a default is written with =', () => {
    expect(() => compileSource(`
      f = (k: = "a") -> k
      @go = () -> { v Text = f(); return v }
    `)).not.toThrow();
    expect(() => compileSource(`
      f = (k: "a") -> k
      @go = () -> { v Text = f(); return v }
    `)).toThrow();
  });
});

describe('a clause that matches a value — a writer\'s, and a class\'s', () => {
  const script = `
    n *Integer = 5
    put! = (0) -> { n <- 0 }
    put! << (k Integer) -> { n <- n + k }
    C = () -> *{
      @label = (k: 1) -> "one"
      @label << (k: Integer) -> "many"
    }
    @put! = (k Integer) -> {
      put!(k)
      return n
    }
    @labels = () -> {
      c = C()
      a Text = c.label(k: 1)
      b Text = c.label(k: 4)
      return a: a, b: b
    }
  `;

  it('a writer\'s clause ends its call', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'put!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'put!': 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
    );
  });

  it('a class\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'labels', fr: 'c' } },
      { output: { id: '1', re: { a: 'one', b: 'many' }, ty: { a: 'Text', b: 'Text' }, to: 'c' } },
    );
  });
});
