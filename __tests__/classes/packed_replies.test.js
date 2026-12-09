import { expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

// A function whose value is a call on another actor replies that call's one value, once,
// however the actor is reached: each path its target marks as replying a packed reply
// (rust's \`instancePackedReplies\`, erlang's \`packedReplies\`), unwrapped where it's the tail.
// One a function replied is in __tests__/types/value_types.test.js.
describe('a function whose value is a call on an actor', () => {
  const script = `
    Box = *(n Integer) -> {
      @one = { n }
    }
    @Pub = *{
      @one = { 2 }
    }
    term R(Integer, f: () -> (Integer))
    k = Box(3)
    pinned *Box = Box(4)

    @child = { k.one() }
    @cell = { pinned.one() }
    @spawned = {
      b = @Pub()
      b.one()
    }
    @field = (r: R) -> { r.f() }
    @tail = (r R) -> { r.f() }
    @returned = (r R) -> { return r.f() }
    @guarded = (r R, n Integer) -> {
      if n == 0 { return 0 }
      r.f()
    }
    @branched = (r R, n Integer) -> { if (n == 0) 0 else r.f() }

    own = { 5 }
    lone = R(0, f: &own)
    kept *R = R(0, f: &own)
    @built = {
      r = R(0, f: &own)
      r.f()
    }
    @constant = { lone.f() }
    @inCell = { kept.f() }
    @handed = { return R(0, f: &own) }
    plus = (a Integer, b Integer) -> { a + b }
    @builtReturn = {
      r = R(0, f: &own)
      return r.f()
    }
    @constantReturn = { return lone.f() }
    @builtNamed = {
      r = R(0, f: &own)
      return v: r.f()
    }
    @constantNamed = { return v: lone.f() }
    @builtGuarded = (n Integer) -> {
      r = R(0, f: &own)
      if n == 0 { return r.f() }
      0
    }
    @builtBranch = (n Integer) -> {
      r = R(0, f: &own)
      if (n == 0) r.f() else 0
    }
    @builtArg = {
      r = R(0, f: &own)
      plus(r.f(), 1)
    }
    @builtOperand = {
      r = R(0, f: &own)
      return r.f() + 1
    }
    @builtBound = {
      r = R(0, f: &own)
      x Integer = r.f()
      return x
    }
    term S(Integer, g: () -> (n: Integer))
    named = { return n: 7 }
    @builtDestructured = {
      s = S(0, g: &named)
      :n Integer = s.g()
      return n
    }
  `;

  // A call on an actor as an `if`'s branch, beside a literal: its reply's one value.
  const branchScript = `
    @Box = *{ @who = { return "public" } }
    bound = (b @Box) -> {
      t Text = if (true) b.who() else "x"
      return t
    }
    chained = (b @Box, n Integer) -> { return if (n == 0) "zero" else if (n == 1) b.who() else "many" }
    blocked = (b @Box) -> {
      t Text = if true {
        u Text = "y"
        b.who()
      } else { "x" }
      return t
    }
    lastLine = (b @Box, n Integer) -> { if (n == 0) "zero" else b.who() }
    @pub = (b @Box | null) -> { return if (b == null) "none" else b.who() }
    @bound = { return bound(@Box()) }
    @chained = { return chained(@Box(), 1) }
    @blocked = { return blocked(@Box()) }
    @untyped = {
      b = @Box()
      x = if (true) b.who() else "x"
      return x
    }
    @last = { return lastLine(@Box(), 1) }
    @viaPub = { return @pub(@Box()) }
    @viaPubNull = { return @pub(null) }
  `;

  it('on a child the file built', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'child', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('on an instance in a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cell', from: 'c' } },
      { output: { id: '1', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });

  it('on an instance the function built', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'spawned', from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('through a reference field of a positional param: the last line, a return, the last line after a guard, a branch of a tail if', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[0, { f: '#<caller:cb>' }]], 'tail'], ty: [[':R']], from: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: 'cb', to: 'caller:cb' }) },
      { input: { id: '1', re: [5], ty: ['Integer'] } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'caller' } },
      { input: { id: '2', op: [[[0, { f: '#<caller:cb>' }]], 'returned'], ty: [[':R']], from: 'caller' } },
      { output: expect.objectContaining({ id: '2', op: 'cb', to: 'caller:cb' }) },
      { input: { id: '2', re: [6], ty: ['Integer'] } },
      { output: { id: '2', re: [6], ty: ['Integer'], to: 'caller' } },
      { input: { id: '3', op: [[[0, { f: '#<caller:cb>' }], 1], 'guarded'], ty: [[':R', 'Integer']], from: 'caller' } },
      { output: expect.objectContaining({ id: '3', op: 'cb', to: 'caller:cb' }) },
      { input: { id: '3', re: [7], ty: ['Integer'] } },
      { output: { id: '3', re: [7], ty: ['Integer'], to: 'caller' } },
      { input: { id: '4', op: [[[0, { f: '#<caller:cb>' }], 1], 'branched'], ty: [[':R', 'Integer']], from: 'caller' } },
      { output: expect.objectContaining({ id: '4', op: 'cb', to: 'caller:cb' }) },
      { input: { id: '4', re: [8], ty: ['Integer'] } },
      { output: { id: '4', re: [8], ty: ['Integer'], to: 'caller' } },
    );
  });

  it('as a branch of an `if` beside a literal: bound, in an `else if`, ending a block, untyped, the last line, a public function\'s `@Box | null` param', async () => {
    await expectBehavior(branchScript,
      { input: { id: '1', op: 'bound', from: 'c' } },
      { output: { id: '1', re: ['public'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: 'chained', from: 'c' } },
      { output: { id: '2', re: ['public'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: 'blocked', from: 'c' } },
      { output: { id: '3', re: ['public'], ty: ['Text'], to: 'c' } },
      { input: { id: '4', op: 'untyped', from: 'c' } },
      { output: { id: '4', re: ['public'], ty: ['Text'], to: 'c' } },
      { input: { id: '5', op: 'last', from: 'c' } },
      { output: { id: '5', re: ['public'], ty: ['Text'], to: 'c' } },
      { input: { id: '6', op: 'viaPub', from: 'c' } },
      { output: { id: '6', re: ['public'], ty: ['Text'], to: 'c' } },
      { input: { id: '7', op: 'viaPubNull', from: 'c' } },
      { output: { id: '7', re: ['none'], ty: ['Text'], to: 'c' } },
    );
  });

  it('through a reference field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ r: [0, { f: '#<caller:cb>' }] }], 'field'], ty: [[{ r: ':R' }]], from: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: 'cb', to: 'caller:cb' }) },
      { input: { id: '1', re: [5], ty: ['Integer'] } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'caller' } },
    );
  });

  // One of the actor's own functions in a type's construction is its address: the call through
  // the field comes back here.
  it('through a reference field built here, of an own function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'built', from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });

  it('through a reference field of a constant', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'constant', from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });

  it('through a reference field of a cell\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inCell', from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });

  it('through a reference field built here or of a constant, returned: whole, named', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'builtReturn', from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'constantReturn', from: 'c' } },
      { output: { id: '2', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: 'builtNamed', from: 'c' } },
      { output: { id: '3', re: [{ v: 5 }], ty: [{ v: 'Integer' }], to: 'c' } },
      { input: { id: '4', op: 'constantNamed', from: 'c' } },
      { output: { id: '4', re: [{ v: 5 }], ty: [{ v: 'Integer' }], to: 'c' } },
    );
  });

  it('through a reference field built here: a guard\'s return, a branch, an arg, an operand, a bind, a destructure', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'builtGuarded'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[0], 'builtBranch'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: 'builtArg', from: 'c' } },
      { output: { id: '3', re: [6], ty: ['Integer'], to: 'c' } },
      { input: { id: '4', op: 'builtOperand', from: 'c' } },
      { output: { id: '4', re: [6], ty: ['Integer'], to: 'c' } },
      { input: { id: '5', op: 'builtBound', from: 'c' } },
      { output: { id: '5', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '6', op: 'builtDestructured', from: 'c' } },
      { output: { id: '6', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a value built with an own function replies its address in the field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'handed', from: 'c' } },
      { output: { id: '1', re: [[0, { f: '#<:~own>' }]], ty: [':R'], to: 'c' } },
    );
  });
});

// A lambda ending in a call of a writer, in a List function: the writer's reply is its value,
// empty when it replies nothing, its declared type's value when it declares one.
describe('a List function\'s lambda ending in a writer', () => {
  const script = `
    total *Integer = 0
    add! = (x Integer) -> { total <- total + x }
    keep! = (x Integer) : Integer -> {
      total <- total + x
      x * 10
    }
    @own! = {
      xs List[Integer] = [1, 2]
      over(xs) (x Integer) -> { add!(x) }
      return total
    }
    @local! = {
      bump! = (x Integer) -> { total <- total + x }
      xs List[Integer] = [3, 4]
      over(xs) (x Integer) -> { bump!(x) }
      return total
    }
    @declared! = {
      xs List[Integer] = [1, 2]
      ys List[Integer] = List.map(xs) (x Integer) -> { keep!(x) }
      return ys
    }
  `;

  it('an actor\'s own writer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'own!', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a writer bound in the handler', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local!', from: 'c' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a writer that declares its reply type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'declared!', from: 'c' } },
      { output: { id: '1', re: [[10, 20]], ty: [['%t', 'List', ['Integer']]], to: 'c' } },
    );
  });
});
