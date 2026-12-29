import { expectBehavior } from '../helpers.js';

// Several values are placed by `...` where a tuple's values go into another: a reply, a tail, a
// lambda's body, a call's args, a destructure's source. `...v` gives a tuple's slots, a term's
// fields, or a plain value itself; the pipe spreads several values and places one whole
// (notes/several-values-take-the-spread-2026-12-28.md).
describe('several values take the spread — runtime', () => {
  const script = `
    two = (n Integer) -> { return n, k: "a" }
    show = (n Integer, k: Text) -> if (k == "a") n * 2 else n
    one = (n Integer) -> n + 1
    Box = (f Integer) -> *{
      @scaled = (n Integer, k: Text) -> { return n * f, k: k }
    }
    @held = (n Integer) -> {
      ...t = two(n)
      return ...t
    }
    @call = (n Integer) -> { return ...two(n) }
    @args = (n Integer) -> {
      ...t = two(n)
      return show(...t), show(...two(n))
    }
    @tail = (n Integer) -> { ...two(n) }
    @lambda = (n Integer) -> {
      g = () -> ...two(n)
      return ...g()
    }
    @cond = (n Integer, c Boolean) -> { return ...if (c) two(n) else two(n + 1) }
    @merge = (n Integer) -> {
      _, :k, ...rest = ...two(n), z: 3
      return k, ...rest
    }
    @piped = (n Integer) -> { return two(n) |> show, n |> one }
    @member = (n Integer) -> {
      b = Box(10)
      return ...(two(n) |> b.scaled())
    }
    @plain = (n Integer) -> { return ...n, z: 3 }
    either = (c Boolean) -> ...if (c) (1, k: "a") else (2, j: 3)
    @eitherHeld = (c Boolean) -> {
      ...t = either(c)
      return ...t
    }
    @eitherCall = (c Boolean) -> { return ...either(c) }
    @guard = (c Boolean) -> {
      if (c) { return 1, k: "a" }
      return 2, k: "b"
    }
  `;

  it("a held tuple's spread replies its slots, as a call's does", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { held: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { call: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [5, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });

  it("a spread is a call's args, held or a call's reply", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { args: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [10, 10], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a tail's and a lambda's body take the spread", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { tail: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { lambda: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [5, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });

  it("a conditional's spread goes outside it", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { cond: [5, false] }, ty: ['Integer', 'Boolean'], fr: 'c' } },
      { output: { id: '1', re: [6, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });

  it("a destructure's source is a spread merged, a later name winning", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { merge: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['a', { z: 3 }], ty: ['Text', { z: 'Integer' }], to: 'c' } },
    );
  });

  it("the pipe spreads several values, and places one whole", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { piped: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [10, 6], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { member: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [50, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });

  it("a plain value's spread is the value", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { plain: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, { z: 3 }], ty: ['Integer', { z: 'Integer' }], to: 'c' } },
    );
  });

  it('a union of shapes is spread by its value, each tagged by its own shape', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { eitherHeld: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { eitherHeld: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: [2, { j: 3 }], ty: ['Integer', { j: 'Integer' }], to: 'c' } },
      { input: { id: '3', op: { eitherCall: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '3', re: [1, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '4', op: { eitherCall: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '4', re: [2, { j: 3 }], ty: ['Integer', { j: 'Integer' }], to: 'c' } },
    );
  });

  it("a guard's reply of positionals and names, as the last line's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guard: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { guard: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: [2, { k: 'b' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });
});


// The List, the fallback, a tuple that may be null, a term and the pipe's override, each where the
// note places the spread.
describe('several values take the spread, in a List, a fallback and a term — runtime', () => {
  const script = `
    two = (n Integer) -> { return n, k: "a" }
    three = (n Integer) -> { return n, k: "a", z: 1 }
    pair = (n Integer) -> { return n, n + 1 }
    none = () -> ()
    maybe = (n Integer) -> ...if (n > 3) (n, k: "m") else null
    h = (n Integer, k: Text) -> if (k == "b") n * 10 else n
    term P(x: Integer, y: Integer)
    show = (x: Integer, y: Integer) -> x * 100 + y
    describe = (p P) -> p.x
    @list = (n Integer) -> {
      ...t = pair(n)
      ...e = none()
      xs List[Integer] = [...t, ...pair(n), ...e, ...n]
      return xs
    }
    @fallback = (n Integer) -> {
      ...t = maybe(n)
      return ...(t ?? two(0))
    }
    @fallbackOne = (n Integer) -> {
      m Integer? = if (n > 3) n else null
      return ...(m ?? 4)
    }
    @nullable = (n Integer) -> {
      ...t = maybe(n)
      return ...t
    }
    @heldIf = (n Integer) -> {
      ...t = two(n)
      return ...if (n > 3) t else two(0)
    }
    @plainOne = (n Integer) -> { return ...n }
    @destr = (n Integer) -> {
      ...t = two(n)
      x, :k = ...t
      return x, k: k
    }
    @termReply = (n Integer) -> {
      p = P(x: n, y: 2)
      return ...p
    }
    @terms = (n Integer) -> {
      p = P(x: n, y: 2)
      return show(...p), p |> describe
    }
    @override = (n Integer) -> { return two(n) |> h(k: "b") }
    @mergeOver = (n Integer) -> {
      ...t = three(n)
      _, :k, ...rest = ...t, z: 3
      return k, ...rest
    }
  `;

  it("a List takes a spread's values, of any count, and a plain value's itself", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { list: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, 6, 5, 6, 5], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });

  it("a fallback's spread goes outside it, as a conditional's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fallback: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, { k: 'm' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { fallback: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [0, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '3', op: { fallbackOne: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { fallbackOne: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('a tuple that may be null, held and spread', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { nullable: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, { k: 'm' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { nullable: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: null, ty: 'null', to: 'c' } },
    );
  });

  it("a conditional's branch holding a tuple, spread", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { heldIf: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { heldIf: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [0, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });

  it('one value spread is itself, and a destructure takes a spread', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { plainOne: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { destr: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [5, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });

  it('a term spread is its fields, and piped it is placed whole', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { termReply: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: { x: 5, y: 2 }, ty: { x: 'Integer', y: 'Integer' }, to: 'c' } },
      { input: { id: '2', op: { terms: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [502, 5], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a name written after a spread wins over the spread's, in a destructure's source", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { mergeOver: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: ['a', { z: 3 }], ty: ['Text', { z: 'Integer' }], to: 'c' } },
    );
  });

  it("a pipe's named arg wins over the spread's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { override: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 50, ty: 'Integer', to: 'c' } },
    );
  });
});
