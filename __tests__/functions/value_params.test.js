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
  `;

  it('a positional value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'fact'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [120], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[true], 'sign'], ty: [['Boolean']], from: 'c' } },
      { output: { id: '2', re: ['yes'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: [[false], 'sign'], ty: [['Boolean']], from: 'c' } },
      { output: { id: '3', re: ['no'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a clause between a value clause and the next of its shape is tried in its order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'order'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['zero'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[1], 'order'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['union'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: [['a'], 'orderText'], ty: [['Text']], from: 'c' } },
      { output: { id: '3', re: ['union'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a named value, one of several, its key a local; the clauses tried in order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1, 'done'], 'describe'], ty: [['Integer', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['1 done!'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[1, 'closed'], 'describe'], ty: [['Integer', 'Text']], from: 'c' } },
      { output: { id: '2', re: ['1 closed!'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: [[1, 'new'], 'describe'], ty: [['Integer', 'Text']], from: 'c' } },
      { output: { id: '3', re: ['2 fresh'], ty: ['Text'], to: 'c' } },
      { input: { id: '4', op: [[1, 'open'], 'describe'], ty: [['Integer', 'Text']], from: 'c' } },
      { output: { id: '4', re: ['1 open'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a public function\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ state: 'done' }], 'status'], ty: [[{ state: 'Text' }]], from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[{ state: 'open' }], 'status'], ty: [[{ state: 'Text' }]], from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('with no clause for another value, a call with one is unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ k: 'a' }], 'only'], ty: [[{ k: 'Text' }]], from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[{ k: 'b' }], 'only'], ty: [[{ k: 'Text' }]], from: 'c' } },
      { output: { id: '2', ex: { only: 'unhandled' }, to: 'c' } },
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
    C = *() -> {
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
      { input: { id: '1', op: [[3], 'put!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [8], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[0], 'put!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [0], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a class\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'labels', from: 'c' } },
      { output: { id: '1', re: [{ a: 'one', b: 'many' }], ty: [{ a: 'Text', b: 'Text' }], to: 'c' } },
    );
  });
});
