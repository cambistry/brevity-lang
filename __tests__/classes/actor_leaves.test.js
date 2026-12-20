import { expectBehavior } from '../helpers.js';

// An actor built in-process (not through a `$new` message) goes out as its
// address the first time it leaves, under its class: whoever built it, it lives
// where its class is declared. Its type is its class's address.
// See notes/class-of-and-self-return-2026-11-23.md.

describe('an actor of a file class leaves the file', () => {
  const script = `
    @Box = () -> *{
      n *Integer = 7
      @get = () -> n
      @bump! = { n <- n + 1 }
    }
    C = () -> *{ @get = () -> 8 }

    @W = () -> *{
      @make = () -> @Box()
    }

    @one = {
      b = @Box()
      return b
    }
    @withValue = {
      b = @Box()
      return b, 1
    }
    @named = {
      b = @Box()
      return box: b
    }
    @typed = {
      b @Box = @Box()
      return b
    }
    @twice = {
      b = @Box()
      return first: b, again: b
    }
    @used = {
      b = @Box()
      b.bump!()
      return b
    }
    @private = {
      c = C()
      return c
    }
    @byAnInstance = {
      w = @W()
      return w.make()
    }

    A = () -> *{
      @make = () -> B()
    } ^ {
      B = () -> *{
        n *Integer = 7
        @get = () -> n
      }
    }

    Outer = (k Integer) -> *{
      Inner = () -> *{ @get = () -> k }
      @make = () -> Inner()
      Mid = () -> *{} ^ {
        Deep = () -> *{ @get = () -> k * 2 }
        @make = () -> Deep()
      }
      @makeDeep = () -> Mid.make()
    }

    @inBlock = {
      a = A()
      return a.make()
    }
    @theInstance = {
      a = A()
      return a
    }
    @inInstance = {
      o = Outer(5)
      return o.make()
    }
    @deeper = {
      o = Outer(5)
      return o.makeDeep()
    }
    @twoInstances = {
      o = Outer(1)
      p = Outer(2)
      return first: o.make(), second: p.make()
    }
  `;

  it('as its address under its class, typed by its class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'one', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c' } },
    );
  });

  it('beside another value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'withValue', fr: 'c' } },
      { output: { id: '1', re: ['#<:Box:1>', 1], ty: [':Box', 'Integer'], to: 'c' } },
    );
  });

  it('as a named value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', fr: 'c' } },
      { output: { id: '1', re: { box: '#<:Box:1>' }, ty: { box: ':Box' }, to: 'c' } },
    );
  });

  it('bound with its class as its type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typed', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c' } },
    );
  });

  it('once: the same actor is the same address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'twice', fr: 'c' } },
      { output: { id: '1', re: { first: '#<:Box:1>', again: '#<:Box:1>' }, ty: { first: ':Box', again: ':Box' }, to: 'c' } },
    );
  });

  it('each actor its own address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'one', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c' } },
      { input: { id: '2', op: 'one', fr: 'c' } },
      { output: { id: '2', re: '#<:Box:2>', ty: ':Box', to: 'c' } },
    );
  });

  it('and answers at that address, with the state it had', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'used', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c' } },
      { input: { id: '2', op: 'get', to: ':Box:1', fr: 'c' } },
      { output: { id: '2', re: 8, ty: 'Integer', to: 'c', fr: ':Box:1' } },
    );
  });

  it('of a protected class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'private', fr: 'c' } },
      { output: { id: '1', re: '#<:~C:1>', ty: ':~C', to: 'c' } },
    );
  });

  it('built by an instance of another class: still under its own class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byAnInstance', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c' } },
    );
  });

  describe('an actor of a class declared in a class leaves the file', () => {
    it('in a class block: under its class, whose class block declares it', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'inBlock', fr: 'c' } },
        { output: { id: '1', re: '#<:~A:~B:1>', ty: ':~A:~B', to: 'c' } },
        { input: { id: '2', op: 'get', to: ':~A:~B:1', fr: 'c' } },
        { output: { id: '2', re: 7, ty: 'Integer', to: 'c', fr: ':~A:~B:1' } },
      );
    });

    it('the class with the block: under its class', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'theInstance', fr: 'c' } },
        { output: { id: '1', re: '#<:~A:1>', ty: ':~A', to: 'c' } },
      );
    });

    it('from an actor of ours answering a caller itself', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'theInstance', fr: 'c' } },
        { output: { id: '1', re: '#<:~A:1>', ty: ':~A', to: 'c' } },
        { input: { id: '2', op: 'make', to: ':~A:1', fr: 'c' } },
        { output: { id: '2', re: '#<:~A:~B:1>', ty: ':~A:~B', to: 'c', fr: ':~A:1' } },
      );
    });

    it('in an instance body: under that instance, which is published with it', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'inInstance', fr: 'c' } },
        { output: { id: '1', re: '#<:~Outer:1:~Inner:1>', ty: ':~Outer:1:~Inner', to: 'c' } },
        { input: { id: '2', op: 'get', to: ':~Outer:1:~Inner:1', fr: 'c' } },
        { output: { id: '2', re: 5, ty: 'Integer', to: 'c', fr: ':~Outer:1:~Inner:1' } },
      );
    });

    it('deeper in an instance: under that instance, then the path down', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'deeper', fr: 'c' } },
        { output: { id: '1', re: '#<:~Outer:1:~Mid:~Deep:1>', ty: ':~Outer:1:~Mid:~Deep', to: 'c' } },
        { input: { id: '2', op: 'get', to: ':~Outer:1:~Mid:~Deep:1', fr: 'c' } },
        { output: { id: '2', re: 10, ty: 'Integer', to: 'c', fr: ':~Outer:1:~Mid:~Deep:1' } },
      );
    });

    it('in an instance body: each instance its own class', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'twoInstances', fr: 'c' } },
        { output: { id: '1', re: { first: '#<:~Outer:1:~Inner:1>', second: '#<:~Outer:2:~Inner:1>' }, ty: { first: ':~Outer:1:~Inner', second: ':~Outer:2:~Inner' }, to: 'c' } },
      );
    });
  });
});

describe('an actor of ours leaves as an arg', () => {
  const script = `
    use Sink = "Sink" as { take (b: Actor) -> () }
    @Box = () -> *{ @get = () -> 7 }
    @W = () -> *{
      @hand = {
        b = @Box()
        Sink.take(b: b)
        return 1
      }
    }
    @forward = {
      b = @Box()
      Sink.take(b: b)
      return b
    }
    @byAnInstance = {
      w = @W()
      x Integer = w.hand()
      return x
    }
  `;

  it('as its address and type, and the same one when it leaves again', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: 'forward', fr: 'c' } },
      { output: { id: '1', op: { take: { b: '#<:Box:1>' } }, ty: { b: ':Box' }, to: 'Sink', fr: ':forward' } },
      { input: { id: '1', re: [], fr: 'Sink' } },
      { output: { id: '9', re: '#<:Box:1>', ty: ':Box', to: 'c' } },
    );
  });

  it('from a send an actor of ours makes', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: 'byAnInstance', fr: 'c' } },
      { output: expect.objectContaining({ op: { take: { b: '#<:Box:1>' } }, ty: { b: ':Box' }, to: 'Sink' }) },
    );
  });
});
