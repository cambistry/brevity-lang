import { compileSource, expectBehavior } from '../helpers.js';

// An actor writes its own published cell as `@a <- v`, as it reads it. A bare `a` names
// a different, private cell.

const script = String.raw`
  @a *Integer = 3
  @twice = { @a * 2 }
  @bump! = { @a <- @a + 1 }
  @set_if! = (b Boolean) -> {
    if b { @a <- 9 }
  }

  @items *List[Integer] = []
  @add! = (n Integer) -> { @items <- @items.append(n) }

  \ A private cell beside a published one of the same name
  b *Integer = 1
  @b *Integer = 2
  @write! = {
    b <- 10
    @b <- 20
  }
  @both = { return b + @b }

  C = *{
    @a *Integer = 3
    @bump! = { @a <- @a + 1 }
  }

  @goClass = {
    x = C()
    y = C()
    x.bump!()
    p Integer = x.a()
    q Integer = y.a()
    return p * 10 + q
  }

  Base = *{
    @a *Integer = 3
  }
  Sub = Base ^ *{
    @bump! = { @a <- @a + 1 }
  }

  @goInherited = {
    s = Sub()
    s.bump!()
    v Integer = s.a()
    return v
  }

  seen *Integer = 0
  c = C()

  @watch. = { sub c.a, (v) -> { seen <- v } }
  @go! = {
    c.bump!()
    return seen
  }
`;

describe('@a <- v', () => {
  it('writes at file level', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bump!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:>'] }) },
      { input: { id: '2', op: 'a', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [4], to: 'c' }) },
    );
  });

  it('writes in a class, and each actor has its own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'goClass', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [43], to: 'c' }) },
    );
  });

  it('writes a cell inherited from a parent', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'goInherited', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [4], to: 'c' }) },
    );
  });

  it('writes a cell with no setter', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'add!'], 'ty': [['Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:>'] }) },
      { input: { id: '2', op: 'items', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [[5]] }) },
    );
  });

  it('writes from a branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'set_if!'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:>'] }) },
      { input: { id: '2', op: 'a', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [9], to: 'c' }) },
    );
  });

  it('a cell of a built-in scalar has no update: <- writes it', () => {
    expect(() => compileSource(`
      @a *Integer = 3
      @replace! = { @a <| 7 }
    `)).toThrow("'@a <| …': '@a' holds an Integer, which has no update; '@a <- …' writes it");
  });

  it('stays separate from a private cell of the same name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'both', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [3], to: 'c' }) },
      { input: { id: '2', op: 'write!', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['#<:>'] }) },
      { input: { id: '3', op: 'both', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: [30], to: 'c' }) },
    );
  });
});

describe('subscribers', () => {
  it('see the write', async () => {
    await expectBehavior(script,
      { input: { id: 's', op: '$sub', to: ':a', from: 'sub' } },
      { output: expect.objectContaining({ id: 's', re: [3], to: 'sub' }) },
      { input: { id: '1', op: 'bump!', from: 'c' } },
      { output: expect.objectContaining({ id: 's', re: [4], to: 'sub' }) },
      { output: expect.objectContaining({ id: '1', re: ['#<:>'] }) },
    );
  });

  it('see a function derived from the cell change too', async () => {
    await expectBehavior(script,
      { input: { id: 's', op: '$sub', to: ':twice', from: 'sub' } },
      { output: expect.objectContaining({ id: 's', re: [6], to: 'sub' }) },
      { input: { id: '1', op: 'bump!', from: 'c' } },
      { output: expect.objectContaining({ id: 's', re: [8], to: 'sub' }) },
      { output: expect.objectContaining({ id: '1', re: ['#<:>'] }) },
    );
  });

  it('in the same file see a class actor\'s write', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'watch.', from: 'c' } },
      { input: { id: '2', op: 'go!', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [4], to: 'c' }) },
    );
  });
});

describe('checks', () => {
  it('a bare name is not the published cell', () => {
    expect(() => compileSource(`
      @a *Integer = 3
      @bump! = { a <- a + 1 }
    `)).toThrow(/'a' isn't in scope — the published cell is '@a'/);
    expect(() => compileSource(`
      @a *Integer = 3
      @get = { return a }
    `)).toThrow(/'a' isn't in scope — the published cell is '@a'/);
    expect(() => compileSource(`
      C = *{
        @a *Integer = 3
        @bump! = { a <- 1 }
      }
    `)).toThrow(/published cell is '@a'/);
  });

  it('a local or param of that name is fine', () => {
    expect(() => compileSource(`
      @a *Integer = 3
      @f = (a Integer) -> { return a }
    `)).not.toThrow();
    expect(() => compileSource(`
      @a *Integer = 3
      @f = {
        a Integer = 1
        return a
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      C = *(a: Integer) -> {
        @a *Integer = a
        @b = { return a }
      }
    `)).not.toThrow();
  });

  it('only a published cell can be written', () => {
    expect(() => compileSource(`
      @f = { return 1 }
      @go! = { @f <- 2 }
    `)).toThrow(/'@f' — it isn't a published cell/);
    // Not the class's, and no actor it's declared in has one (a write to the file's
    // own `@a` is a message to it: outer_writes.test.js).
    expect(() => compileSource(`
      C = *{
        @go! = { @a <- 2 }
      }
      @go = () -> 1
    `)).toThrow("'@a' is not defined");
  });

  it('a write needs !, unless the cell is untracked', () => {
    expect(() => compileSource(`
      @a *Integer = 3
      @bump = { @a <- 1 }
    `)).toThrow(/'@bump' writes/);
    expect(() => compileSource(`
      untracked @log *Text = ""
      @note = (m Text) -> {
        @log <- @log + m
        return 1
      }
    `)).not.toThrow();
  });
});
