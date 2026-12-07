import { expectBehavior } from '../helpers.js';

describe('returning an actor call — runtime', () => {
  const script = String.raw`
    use Svc = "svc" as { t () -> (Integer) }

    \ returning a call on an instance
    @Box = *{
      n *Integer = 5
      @one = { return 1 }
      @two = { return 1, 2 }
      @named = { return a: 1 }
      @plus = (i Integer) -> { return i + 1 }
      @get = { return n }
      @inc! = { n <- n + 1 }
    }

    @sole = {
      b = @Box()
      return b.one()
    }
    @constructed = {
      return @Box().one()
    }
    @several = {
      b = @Box()
      return b.two()
    }
    @wholeNamed = {
      b = @Box()
      return b.named()
    }
    @withArg = {
      b = @Box()
      return b.plus(4)
    }
    @withParam = (t Text) -> {
      b = @Box()
      return b.one()
    }
    @chained = {
      b = @Box()
      return b.inc!().get()
    }
    @oneOfTwo = {
      b = @Box()
      return b.one(), 2
    }
    @namedField = {
      b = @Box()
      return z: b.one()
    }
    @tail = {
      b = @Box()
      b.one()
    }
    @typed = {
      b = @Box()
      return b.one() as Integer
    }

    \ returning a call on a remote
    @go = {
      return Svc.t()
    }
  `;

  // Returning a call on an actor waits for its reply, as a bind does.

  it('returning a call on an instance — replies with its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sole', from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
  it('returning a call on an instance — on an instance constructed in place', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'constructed', from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
  it('returning a call on an instance — keeps several positionals', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'several', from: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });
  it('returning a call on an instance — keeps a named reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'wholeNamed', from: 'c' } },
      { output: { id: '1', re: [{ a: 1 }], ty: [{ a: 'Integer' }], to: 'c' } },
    );
  });
  it('returning a call on an instance — passes args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'withArg', from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });
  it('returning a call on an instance — tags the reply with nothing from the request', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['x'], 'withParam'], 'ty': [['Text']], from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
  it('returning a call on an instance — follows a chain', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'chained', from: 'c' } },
      { output: { id: '1', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });
  it('returning a call on an instance — takes the sole value beside another field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'oneOfTwo', from: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });
  it('returning a call on an instance — takes the sole value in a named field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'namedField', from: 'c' } },
      { output: { id: '1', re: [{ z: 1 }], ty: [{ z: 'Integer' }], to: 'c' } },
    );
  });
  it('returning a call on an instance — as a tail expression', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tail', from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
  it('returning a call on an instance — with an as', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typed', from: 'c' } },
      { output: { id: '1', re: [1], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('returning a call on a remote — waits for the reply', async () => {
    await expectBehavior(script,
      { input: { id: '99', op: 'go', from: 'c' } },
      { output: expect.objectContaining({ op: 't', to: 'svc' }) },
      { input: { id: '1', re: [7], 'ty': ['Integer'] } },
      { output: { id: '99', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });
});

// One script for the branch describe and the protected-function describe.
const branchScript = String.raw`
    @Box = *{
      @one = { return 1 }
    }

    @returned = (c Boolean) -> {
      b = @Box()
      if c { return b.one() }
      return 9
    }
    @bound = (c Boolean) -> {
      b = @Box()
      if c {
        r = b.one()
        return r
      }
      return 9
    }
    @other = (c Boolean) -> {
      b = @Box()
      if c { return 9 }
      return b.one()
    }
    @nested = (c Boolean) -> {
      b = @Box()
      if c {
        if c { return b.one() }
      }
      return 9
    }
    @rebound = (c Boolean) -> {
      b = @Box()
      r = 5
      if c {
        s = b.one()
        return s, r
      }
      return r
    }
    @Outer = *{
      @viaBranch = (c Boolean) -> {
        b = @Box()
        if c { return b.one() }
        return 9
      }
    }

    \ A call that fails.
    @Mixed = *{
      mixed = (b Boolean) -> {
        if b { return 1 }
        return "x"
      }
      @bad = { return mixed(false) as Integer }
    }

    @go = (c Boolean) -> {
      b = @Mixed()
      if c { return b.bad() }
      return 9
    }

    \ An actor a protected function builds and returns.
    @G = *{ @kind = () -> 1 }
    @U = *{
      mk = () -> @G()
      @make = { p = mk(); x Integer = p.kind(); return x }
    }
`;

// A call's reply bound whole, typed by its shape, and returned: the reply forwarded.
describe('returning an actor call — bound by its shape first', () => {
  const script = `
    @Box = *{
      @two = { return 1, 2 }
      @named = { return a: 1 }
    }
    @object = {
      b = @Box()
      x = b.two() as (Integer, Integer)
      return x
    }
    @objectNamed = {
      b = @Box()
      x = b.named() as (a: Integer)
      return x
    }
  `;

  it('positional', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'object', from: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });
  it('named', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'objectNamed', from: 'c' } },
      { output: { id: '1', re: [{ a: 1 }], ty: [{ a: 'Integer' }], to: 'c' } },
    );
  });
});

describe('a call on an instance inside a branch', () => {
  const script = branchScript;

  it('returned', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'returned'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
  it('bound', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'bound'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 'c' }) },
    );
  });
  it('the branch not taken', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'returned'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: [9], 'ty': ['Integer'], to: 'c' } },
    );
  });
  it('after the branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[false], 'other'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });
  it('tags the other path', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'other'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', re: [9], 'ty': ['Integer'], to: 'c' } },
    );
  });
  it('in a nested branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'nested'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1], to: 'c' }) },
    );
  });
  it('reads a local from before the branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'rebound'], 'ty': [['Boolean']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [1, 5], to: 'c' }) },
    );
  });
  it('in a class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Outer', from: 'c' } },
      { output: { id: '1', re: ['#<:Outer:1>'], 'ty': [':Outer'], to: 'c', from: ':Outer' } },
      { input: { id: '2', op: [[true], 'viaBranch'], 'ty': [['Boolean']], to: ':Outer:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [1], to: 'c', from: ':Outer:1' }) },
    );
  });
  it('a failure in the call', async () => {
    await expectBehavior(branchScript,
      { input: { id: '1', op: [[true], 'go'], 'ty': [['Boolean']], from: 'c' } },
      { output: { id: '1', ex: { 'go': 'error' }, to: 'c' } },
    );
  });
});
describe('an actor a protected function builds and returns', () => {
  const script = branchScript;

  it('is messaged by the caller', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[], '$new'], to: ':U', from: 'c' } },
      { output: { id: '1', re: ['#<:U:1>'], ty: [':U'], to: 'c', from: ':U' } },
      { input: { id: '2', op: 'make', to: ':U:1', from: 'c' } },
      { output: { id: '2', re: [1], ty: ['Integer'], to: 'c', from: ':U:1' } },
    );
  });
});
