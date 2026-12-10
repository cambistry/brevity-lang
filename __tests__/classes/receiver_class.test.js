import { expectBehavior, compileSource } from '../helpers.js';

// A receiver's class is read from its one type (notes/every-name-is-typed-2026-12-08.md): a name
// bound to a construction is of its class, a construction inline is, a union is of each member's,
// null dropped where it's ruled out. A call on a union of classes replies as their methods do: one
// type where they agree, their union where they differ.
describe('a call on a receiver, by its class', () => {
  const script = `
    Counter = *(n Integer) -> {
      @get = () -> value: n
    }
    @Box = *{ @who = { return "public" } }
    @Bin = *{ @who = { return "bin" } }
    @Num = *{ @who = { return 1 } }

    bound = () -> {
      c = Counter(5)
      return c.get()
    }
    inline = () -> { return Counter(6).get() }
    nullable = (c Counter | null) -> {
      if (c == null) { return value: 0 }
      return c.get()
    }
    @boundFwd = {
      :value Integer = bound()
      return value
    }
    @inlineFwd = {
      :value Integer = inline()
      return value
    }
    @nullableFwd = {
      :value Integer = nullable(Counter(7))
      return value
    }
    @nullableNone = {
      :value Integer = nullable(null)
      return value
    }

    guarded = (b @Box | null) -> {
      if (b == null) { return "none" }
      return b.who()
    }
    @guardedBox = { return guarded(@Box()) }
    @guardedNull = { return guarded(null) }
    @both = (b @Box | null) -> { if (b == null) "none" else b.who() }
    @bothBox = { return @both(@Box()) }

    either = (b @Box | @Bin) -> { return b.who() }
    eitherBound = (b @Box | @Bin) -> {
      v = b.who()
      return v
    }
    eitherTyped = (b @Box | @Bin) -> {
      v Text = b.who()
      return v
    }
    differ = (b @Box | @Num) -> {
      v = b.who()
      return v
    }
    @unions = { return either(@Bin()), eitherBound(@Box()), eitherTyped(@Bin()), differ(@Num()) }

    g = () -> { return value: 1 }
    @lambdaOwn = {
      f = () -> { return g() }
      :value Integer = f()
      return value
    }
    @lambdaInstance = {
      c = Counter(3)
      f = () -> { return c.get() }
      :value Integer = f()
      return value
    }
  `;

  it('a forwarded reply of a call on a bound name, a construction inline, a name of a class or null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'boundFwd', from: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inlineFwd', from: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'nullableFwd', from: 'c' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'nullableNone', from: 'c' } },
      { output: { id: '4', re: 0, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call on a name of a class or null, after a guard and in an if; on a union of two classes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'guardedBox', from: 'c' } },
      { output: { id: '1', re: 'public', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'guardedNull', from: 'c' } },
      { output: { id: '2', re: 'none', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'bothBox', from: 'c' } },
      { output: { id: '3', re: 'public', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: 'unions', from: 'c' } },
      { output: { id: '4', re: ['bin', 'public', 'bin', 1], ty: ['Text', 'Text', 'Text', 'Integer'], to: 'c' } },
    );
  });

  it('a lambda local forwarding a call, of an own function and on an instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambdaOwn', from: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'lambdaInstance', from: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});

// A destructure of a call on an instance reads its receiver as any call does: a List's element,
// a local bound to a cell, an `over` loop's element, a pointer local.
describe('a destructure of a call on an instance, by its receiver', () => {
  const script = `
    Bx = *(n Integer) -> {
      @both = () -> { return n, "box" }
    }
    bx *Bx = Bx(3)
    boxes *List[Bx] = [Bx(4)]
    @listElem = {
      n Integer, l Text = (boxes[0] as Bx).both()
      return "#{n} #{l}"
    }
    @localOfCell = {
      b = bx
      n Integer, l Text = b.both()
      return "#{n} #{l}"
    }
    @overElem = {
      result List[Text] = over(boxes) (b Bx) -> {
        n Integer, l Text = b.both()
        "#{n} #{l}"
      }
      return result
    }
    @pointer = {
      p = *Bx(5)
      n Integer, l Text = p.both()
      return "#{n} #{l}"
    }
  `;

  it('a List\'s element, a local bound to a cell, an over loop\'s element, a pointer local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'listElem', from: 'c' } },
      { output: { id: '1', re: '4 box', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'localOfCell', from: 'c' } },
      { output: { id: '2', re: '3 box', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'overElem', from: 'c' } },
      { output: { id: '3', re: ['4 box'], ty: ['%t', 'List', ['Text']], to: 'c' } },
      { input: { id: '4', op: 'pointer', from: 'c' } },
      { output: { id: '4', re: '5 box', ty: 'Text', to: 'c' } },
    );
  });
});

describe('a name no path of a forwarded reply returns', () => {
  it('is refused as one a plain function doesn\'t return', () => {
    expect(() => compileSource(`
      Counter = *(n Integer) -> {
        @get = () -> value: n
      }
      tp = (c Counter) -> { return c.get() }
      @r = {
        :nope Integer = tp(Counter(10))
        return nope
      }
    `)).toThrow("Cannot destructure 'nope' from 'tp()' — it returns no named 'nope'");
  });
});
