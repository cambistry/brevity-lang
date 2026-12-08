import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Subclass consumption — runtime behavior across targets
//
// Compile-time discipline is covered by subclass_consumption.test.js. This file
// asserts that the runtime dispatch actually produces the right value on every
// target, so any future parity drift between js / erlang / rust is caught.
// Synthetic domain-neutral types.
// ═══════════════════════════════════════════════════════════════════════════════

const script = String.raw`
  \ Inherited method on subclass value
  T = *(x Integer) -> {
    @a = () -> result: x as Integer
  }
  U = T ^ *(x Integer, y Integer) -> {
    super(x)
    @b = () -> result: y as Integer
  }

  @callInherited = () -->
    u = U(11, 13)
    :result Integer = u.a()
    return :result as Integer
  end @callInherited

  @callOwn = () -->
    u = U(11, 13)
    :result Integer = u.b()
    return :result as Integer
  end @callOwn

  \ Override fires on the subclass actor
  Over = * {
    @a = () -> result: 1
  }
  OverSub = Over ^ *{
    @a = () -> result: 2
  }

  @superCall = () -->
    t = Over()
    :result Integer = t.a()
    return :result as Integer
  end @superCall

  @subCall = () -->
    u = OverSub()
    :result Integer = u.a()
    return :result as Integer
  end @subCall

  \ Inherited state
  Counter = *{
    a *Integer = 0
    @add! = (i Integer) -> { a <- a + i }
    @get = { return a }
  }

  More = Counter ^ *{
    @more = { return 10 }
  }

  @writesOwnCopy = {
    s = More()
    s.add!(4)
    n Integer = s.get()
    return n
  }

  Sub = Counter ^ *{}

  @eachOwnCopy = {
    s = Sub()
    t = Sub()
    s.add!(4)
    t.add!(5)
    x Integer = s.get()
    y Integer = t.get()
    return x * 10 + y
  }

  Mid = Counter ^ *{}
  Leaf = Mid ^ *{}

  @grandparent = {
    s = Leaf()
    s.add!(4)
    n Integer = s.get()
    return n
  }

  Hundred = Counter ^ *{
    a *Integer = 100
  }

  @subclassValue = {
    s = Hundred()
    s.add!(4)
    n Integer = s.get()
    return n
  }

  Fifty = Counter ^ *{
    a *Integer = 50
  }
  FiftyLeaf = Fifty ^ *{}

  @nearestWins = {
    s = FiftyLeaf()
    s.add!(4)
    n Integer = s.get()
    return n
  }

  Two = *{
    a *Integer = 2
  }
  Tens = Two ^ *{
    b *Integer = a * 10
    @get = { return b }
  }

  @parentFirst = {
    s = Tens()
    n Integer = s.get()
    return n
  }

  Base = *{
    label Text = "base"
    size Integer = Text.size(label)
    @size = () -> size
  }
  Labelled = Base ^ *{
    label = "hello!"
    super()
  }

  @aboveSuper = {
    s = Labelled()
    v Integer = s.size()
    return v
  }

  Twice = Counter ^ *{
    @twice = { return a * 2 }
  }

  @readsInherited = {
    s = Twice()
    s.add!(4)
    n Integer = s.twice()
    return n
  }

  Published = *{
    @a *Integer = 3
  }
  ExposedSub = Published ^ *{}

  @publishedField = {
    s = ExposedSub()
    x Integer = s.a()
    s.a <- 9
    y Integer = s.a()
    return x * 10 + y
  }

  Seeded = *(n Integer) -> {
    a *Integer = n
    @get = { return a }
  }
  SeededSub = Seeded ^ *{}

  @stateParam = {
    s = SeededSub(7)
    v Integer = s.get()
    return v
  }

  \ A subclass's actor where its parent is expected
  @PT = *{
    @get = { return 1 }
  }
  @PU = @PT ^ *{
    @get = { return 4 }
  }
  take = (t @PT) -> { x Integer = t.get(); return x }
  @viaParent = { u = @PU(); x Integer = take(u); return x }
`;

describe('subclass runtime — inherited method on subclass value', () => {
  it('inherited method returns the superclass-declared value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callInherited', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 11 }], to: 'c' } },
    );
  });

  it('own method returns the subclass-declared value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOwn', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 13 }], to: 'c' } },
    );
  });
});

// Static narrowing (`u T = U(...)`) is exercised at compile time in
// subclass_consumption.test.js (the validator rejects subclass-only method
// calls on a superclass-narrowed value). The runtime currently rejects the
// narrowed assignment itself with an unrelated error, so that combination
// is not asserted here.

describe('subclass runtime — override fires on the subclass actor', () => {
  // OverSub overrides @a. A direct call on an OverSub actor runs its implementation,
  // even though @a is also defined on the superclass.
  it('superclass actor runs superclass @a', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'superCall', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  it('subclass actor runs subclass override of @a', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'subCall', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } },
    );
  });
});

describe('subclass runtime — inherited method that writes the superclass\'s state', () => {
  it('writes the subclass actor\'s own copy', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'writesOwnCopy', from: 'c' } },
      { output: { id: '1', re: [4], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('subclass runtime — inherited state', () => {
  it('each subclass actor has its own copy', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'eachOwnCopy', from: 'c' } },
      { output: { id: '1', re: [45], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('reaches through a grandparent', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'grandparent', from: 'c' } },
      { output: { id: '1', re: [4], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('starts from the value the subclass declares', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'subclassValue', from: 'c' } },
      { output: { id: '1', re: [104], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('the nearest class\'s value wins through a chain', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nearestWins', from: 'c' } },
      { output: { id: '1', re: [54], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('the parent\'s constructor body runs before the subclass\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'parentFirst', from: 'c' } },
      { output: { id: '1', re: [20], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a child supplies a parent\'s value by redeclaring it above super()', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'aboveSuper', from: 'c' } },
      { output: { id: '1', re: [6], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a subclass method reads the inherited state', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'readsInherited', from: 'c' } },
      { output: { id: '1', re: [8], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a published state field is inherited', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'publishedField', from: 'c' } },
      { output: { id: '1', re: [39], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a state param of the parent still seeds the copy', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'stateParam', from: 'c' } },
      { output: { id: '1', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe("subclass runtime — a subclass's actor where its parent is expected", () => {
  it("a call on it runs the subclass's override", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaParent', from: 'c' } },
      { output: { id: '1', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });
});
