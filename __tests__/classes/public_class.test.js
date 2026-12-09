import { extract } from '../../index.js';
import { expectBehavior, compileSource } from '../helpers.js';

// A public class is named `@Pub` in its own file, and is part of the file's doc.

// The runtime cases but those of "Box and @Box are different classes", whose doc is checked whole.
const script = String.raw`
  use Svc = "./svc" as {
    note. () => .
  }

  \ A public class in its own file
  @Five = *{
    @one = { return 5 }
  }
  @PubArg = *(n Integer) -> {
    @get = { return n }
  }
  @Base = *{
    @one = { return 1 }
  }
  @Sub = @Base ^ *{
    @two = { return 2 }
  }

  @goOne = {
    p = @Five()
    n Integer = p.one()
    return n
  }
  @goArg = {
    p = @PubArg(7)
    v Integer = p.get()
    return v
  }
  @goSub = {
    s = @Sub()
    a Integer = s.one()
    b Integer = s.two()
    return a + b
  }

  @Box = *{
    n *Integer = 0
    secret = { return "secret" }
    #hidden = { return "hidden" }

    @who = { return "public" }
    @get = { return n }
    @bump! = { n <- n + 1 }
    @maybe! = (c Boolean) -> {
      if c { return self }
      n <- 10
      return self
    }
    @pair! = {
      n <- n + 1
      return (self, n)
    }
    @named! = {
      n <- n + 1
      return (me: self, n: n)
    }
    @viaSecret = {
      t Text = secret()
      return t
    }
    @viaHidden = {
      t Text = #hidden()
      return t
    }
  }

  Box = *{
    @who = { return "private" }
    @pair = { return (self, 5) }
    @get = { return 7 }
  }

  \ A class named with '!' writes while constructing: here it tells 'Svc'.
  @Pub! = *{
    n *Integer = 0
    Svc.note...

    @go! = { n <- 1 }
  }

  @localPair = {
    b = Box()
    (a, k) = b.pair()
    v Integer = a.get()
    return (v, k)
  }

  @localWho = {
    b = @Box()
    t Text = b.who()
    return t
  }

  \ Passing an actor to a function
  @takes = (b @Box) -> {
    t Text = b.who()
    return t
  }
  takesPrivately = (b @Box) -> {
    t Text = b.who()
    return t
  }
  takesTheOther = (b Box) -> {
    t Text = b.who()
    return t
  }
  bumps! = (b @Box) -> {
    b.bump!()
  }

  returnsItsCall = (b @Box) -> { return b.who() }
  untyped = (b Anything) -> { return b.who() }
  anActor = (b Actor) -> { return b.who() }
  namedActor = (b: Actor) -> { return b.who() }

  @returnsTyped = { return returnsItsCall(@Box()) }
  @returnsUntyped = { return untyped(@Box()) }
  @returnsUntypedBound = {
    b = @Box()
    return untyped(b)
  }
  @returnsActor = { return anActor(@Box()) }
  @returnsNamedActor = { return namedActor(b: @Box()) }
  @boundAsActor = {
    a Actor = @Box()
    return a.who()
  }
  @returnsActorBound = {
    b = @Box()
    return anActor(b)
  }
  maybeBox = (b @Box | null) -> { return if (b == null) "none" else b.who() }
  maybeActor = (b Actor | null) -> { return if (b == null) "none" else b.who() }
  @maybeBoxGiven = { return maybeBox(@Box()) }
  @maybeBoxNull = { return maybeBox(null) }
  @maybeActorGiven = { return maybeActor(@Box()) }
  @maybeActorNull = { return maybeActor(null) }
  maybeNamed = (b: @Box | null) -> { return if (b == null) "none" else b.who() }
  @maybeNamedGiven = { return maybeNamed(b: @Box()) }
  @maybeNamedNull = { return maybeNamed(b: null) }
  @maybeHeld = {
    b = @Box()
    return maybeBox(b)
  }
  boundIf = (b @Box) -> {
    t Text = if (true) b.who() else "x"
    return t
  }
  chainedIf = (b @Box, n Integer) -> { return if (n == 0) "zero" else if (n == 1) b.who() else "many" }
  blockIf = (b @Box) -> {
    t Text = if true {
      u Text = "y"
      b.who()
    } else { "x" }
    return t
  }
  @maybePub = (b @Box | null) -> { return if (b == null) "none" else b.who() }
  @callInIf = { return boundIf(@Box()) }
  @callInElseIf = { return chainedIf(@Box(), 1) }
  @callEndingABlock = { return blockIf(@Box()) }
  @toMaybePub = { return @maybePub(@Box()) }

  @toPublic = {
    r Text = @takes(@Box())
    return r
  }
  @toPrivate = {
    r Text = takesPrivately(@Box())
    return r
  }
  @toPrivateClass = {
    r Text = takesTheOther(Box())
    return r
  }
  @bound = {
    b = @Box()
    r Text = @takes(b)
    return r
  }
  takesNamed = (b: @Box) -> {
    t Text = b.who()
    return t
  }
  @named = {
    b = @Box()
    r Text = takesNamed(b: b)
    s Text = b.who()
    return r + s
  }
  @sameActor! = {
    b = @Box()
    bumps!(b)
    n Integer = b.get()
    return n
  }

  \ W and @W! are different classes
  @W! = *{
    Svc.note...
    @who = { return "public" }
  }

  W = *{
    @who = { return "private" }
  }

  @public! = {
    w @W = @W!()
    t Text = w.who()
    return t
  }
  @private = {
    w = W()
    t Text = w.who()
    return t
  }
`;

describe('public class in its own file', () => {
  it('is constructed by its name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'goOne', from: 'c' } },
      { output: { id: '1', re: [5], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('takes constructor args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'goArg', from: 'c' } },
      { output: { id: '1', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('can be a superclass', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'goSub', from: 'c' } },
      { output: { id: '1', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('is checked like any class', () => {
    expect(() => compileSource(`
      @Pub = *{
        @one = { return 5 }
      }
      @go = {
        p = @Pub()
        n Integer = p.nope()
        return n
      }
    `)).toThrow(/has no method 'nope'/);
  });

  it('can\'t be declared twice', () => {
    expect(() => compileSource(`
      @Pub = *{}
      @Pub = *{}
      @go = { return 1 }
    `)).toThrow(/'@Pub' is declared more than once/);
  });

  it('can\'t share a name with a function', () => {
    expect(() => compileSource(`
      @Pub = *{}
      @Pub = { return 1 }
      @go = { return 1 }
    `)).toThrow(/'@Pub' is declared as both a class and a function/);
  });

  it('a bare name doesn\'t reach it', () => {
    expect(() => compileSource(`
      @Pub = *{}
      @go = {
        p = Pub()
        return 1
      }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
    expect(() => compileSource(`
      @Pub = *{}
      p = Pub()
      @go = { return 1 }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
    expect(() => compileSource(`
      @Pub! = *{}
      @go! = {
        p = Pub!()
        return 1
      }
    `)).toThrow(/'Pub!' isn't in scope — the public class is '@Pub!'/);
  });

  it('a bare name doesn\'t reach it as a superclass or a type', () => {
    expect(() => compileSource(`
      @Pub = *{}
      @Sub = Pub ^ *{}
      @go = { return 1 }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
    expect(() => compileSource(`
      @Pub = *{}
      @go = {
        p Pub = @Pub()
        return 1
      }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
    expect(() => compileSource(`
      @Pub = *{}
      @go = (p Pub) -> { return 1 }
    `)).toThrow(/'Pub' isn't in scope — the public class is '@Pub'/);
  });

  it('errors name it as it\'s written', () => {
    expect(() => compileSource(`
      @Pub = *{}
      @go = {
        p = @Pub()
        n Integer = p.nope()
        return n
      }
    `)).toThrow(/'@Pub' has no method 'nope'/);
  });
});

describe('Box and @Box are different classes', () => {
  const boxes = `
    @Box = *{
      @who = { return "public" }
    }

    Box = *{
      @who = { return "private" }
    }

    @Arg = *(n Integer) -> {
      @get = { return n }
    }

    @PubSub = @Box ^ *{
      @own = { return "pubsub" }
    }

    PrivSub = Box ^ *{
      @own = { return "privsub" }
    }

    @Wrapper = @Box ^ *{
      @viaInner = {
        t Text = base.who()
        return t
      }
    }

    @Nearer = *{
      @Box = { return "own function" }
      @call = {
        t Text = @Box()
        return t
      }
    }

    held = @Box()

    @public = {
      b = @Box()
      t Text = b.who()
      return t
    }
    @private = {
      b = Box()
      t Text = b.who()
      return t
    }
    @inPlace = {
      t Text = @Box().who()
      return t
    }
    @annotated = {
      b @Box = @Box()
      t Text = b.who()
      return t
    }
    @withArg = {
      a = @Arg(7)
      n Integer = a.get()
      return n
    }
    @viaHeld = {
      t Text = held.who()
      return t
    }
    @pubSubWho = {
      s = @PubSub()
      t Text = s.who()
      return t
    }
    @privSubWho = {
      s = PrivSub()
      t Text = s.who()
      return t
    }
    @wrapped = {
      w = @Wrapper()
      t Text = w.viaInner()
      return t
    }
    @ownFunctionFirst = {
      n = @Nearer()
      t Text = n.call()
      return t
    }
  `;


  it('@Box() constructs the public class', async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'public', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('Box() constructs the private class', async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'private', from: 'c' } },
      { output: { id: '1', re: ['private'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('@Box() can be used in place', async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'inPlace', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('@Box is a type', async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'annotated', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('@Box is a param\'s type', () => {
    expect(() => compileSource(`
      @Box = *{
        @who = { return "x" }
      }
      @go = (b @Box) -> {
        t Text = b.nope()
        return t
      }
    `)).toThrow(/'@Box' has no method 'nope'/);
  });
  it('@Arg() takes args', async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'withArg', from: 'c' } },
      { output: { id: '1', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });
  it('a file-level @Box() is held in a cell', async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'viaHeld', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('@Box is a superclass', async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'pubSubWho', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('Box is a separate superclass', async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'privSubWho', from: 'c' } },
      { output: { id: '1', re: ['private'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it("@Box's layer is reached through base", async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'wrapped', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('a class\'s own @Box comes before the file\'s', async () => {
    await expectBehavior(boxes,
      { input: { id: '1', op: 'ownFunctionFirst', from: 'c' } },
      { output: { id: '1', re: ['own function'], 'ty': ['Text'], to: 'c' } },
    );
  });

  it('the doc names only the public class, without its @', () => {
    const { interface: doc } = compileSource(boxes);
    expect(doc.service[':Box']).toEqual({
      public: { $new: [{ re: [':Box'], writes: false }] },
      instance: { public: { who: [{ re: ['Text'], writes: false }] } },
    });
    expect(doc.service[':PubSub'].extends).toEqual([':Box']);
    expect(Object.keys(doc.service).filter(k => k.startsWith(':'))).toEqual([':Box', ':Arg', ':PubSub', ':Wrapper', ':Nearer']);
  });
});

// A self-return from an actor made by `#new` replies as `#new` did: the actor's
// address in `re`, its class in `ty`. The file actor made it, so it adds the class.
describe('a self-return from an actor made by #new', () => {
  it('names the actor and its class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
      { output: { id: '1', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box' } },
      { input: { id: '2', op: 'bump!', to: ':Box:1', from: 'c' } },
      { output: { id: '2', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box:1' } },
    );
  });

  it('from an early return', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:Box:1>'] }) },
      { input: { id: '2', op: [[true], 'maybe!'], 'ty': [['Boolean']], to: ':Box:1', from: 'c' } },
      { output: { id: '2', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box:1' } },
      { input: { id: '3', op: [[false], 'maybe!'], 'ty': [['Boolean']], to: ':Box:1', from: 'c' } },
      { output: { id: '3', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box:1' } },
      { input: { id: '4', op: 'get', to: ':Box:1', from: 'c' } },
      { output: expect.objectContaining({ id: '4', re: [10] }) },
    );
  });

  it('a class named with ! keeps it in its class address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Pub!', from: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: ['#<:Pub!:1>'], 'ty': [':Pub!'], to: 'c', from: ':Pub!' } },
      { input: { id: '2', op: 'go!', to: ':Pub!:1', from: 'c' } },
      { output: { id: '2', re: ['#<:Pub!:1>'], 'ty': [':Pub!'], to: 'c', from: ':Pub!:1' } },
    );
  });
});

// `self` as one slot of several: `#<:>` in `re`, a bare `@` in `ty`. The parent that
// made the actor fills in both, as for a whole-value self-return.
describe('self as one of several return values', () => {
  it('positional: the parent names the actor and its class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
      { output: { id: '1', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box' } },
      { input: { id: '2', op: 'pair!', to: ':Box:1', from: 'c' } },
      { output: { id: '2', re: ['#<:Box:1>', 1], 'ty': [':Box', 'Integer'], to: 'c', from: ':Box:1' } },
    );
  });

  it('named: the parent names the actor and its class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
      { output: { id: '1', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box' } },
      { input: { id: '2', op: 'named!', to: ':Box:1', from: 'c' } },
      { output: { id: '2', re: [{ me: '#<:Box:1>', n: 1 }], 'ty': [{ me: ':Box', n: 'Integer' }], to: 'c', from: ':Box:1' } },
    );
  });

  it('in process: the caller gets the actor it called', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'localPair', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [7, 5], to: 'c' }) },
    );
  });
});

describe('#new beside @Box()', () => {
  it('#new reaches the public class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
      { output: { id: '1', re: ['#<:Box:1>'], 'ty': [':Box'], to: 'c', from: ':Box' } },
      { input: { id: '2', op: 'who', to: ':Box:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['public'], to: 'c', from: ':Box:1' }) },
    );
  });

  it('an actor made by #new calls its own private functions', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:Box:1>'] }) },
      { input: { id: '2', op: 'viaSecret', to: ':Box:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['secret'] }) },
      { input: { id: '3', op: 'viaHidden', to: ':Box:1', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: ['hidden'] }) },
    );
  });

  it('outside, an actor\'s private functions don\'t answer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['#<:Box:1>'] }) },
      { input: { id: '2', op: '~secret', to: ':Box:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', ex: { '~secret': 'unhandled' } }) },
      { input: { id: '3', op: '#hidden', to: ':Box:1', from: 'c' } },
      { output: expect.objectContaining({ id: '3', ex: { '#hidden': 'unhandled' } }) },
    );
  });

  it('@Box() gives its actor no registered address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'localWho', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
      { input: { id: '2', op: 'who', to: ':Box:1', from: 'c' } },
      { output: expect.objectContaining({ id: '2', ex: expect.anything() }) },
    );
  });
});

describe('passing an actor to a function', () => {
  it('the doc names the param\'s type without its @', () => {
    expect(extract(script).interface.service.public.takes).toEqual([{ args: [':Box'], re: ['Text'], writes: false }]);
  });


  it('a public function can call it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'toPublic', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('a private function can call it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'toPrivate', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('a private class\'s actor passes too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'toPrivateClass', from: 'c' } },
      { output: { id: '1', re: ['private'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('one held in a local passes too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bound', from: 'c' } },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('a named arg passes it, and the caller keeps it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', from: 'c' } },
      { output: { id: '1', re: ['publicpublic'], 'ty': ['Text'], to: 'c' } },
    );
  });
  it('the function reaches the same actor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sameActor!', from: 'c' } },
      { output: { id: '1', re: [1], 'ty': ['Integer'], to: 'c' } },
    );
  });
  // Nothing annotates these returns, so there's no type to tag the reply with.
  it('a function can return its call on it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'returnsTyped', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
  });
  it('an `Anything` param takes it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'returnsUntyped', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
  });
  it('an `Anything` param takes one held in a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'returnsUntypedBound', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
  });
  it('an `Actor` param takes it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'returnsActor', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
  });
  it('a named `Actor` param takes it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'returnsNamedActor', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
  });
  it('a bind typed `Actor` holds it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'boundAsActor', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
  });
  it('an `Actor` param takes one held in a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'returnsActorBound', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
  });
  it('an `@Box | null` param takes it, or null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'maybeBoxGiven', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
    await expectBehavior(script,
      { input: { id: '2', op: 'maybeBoxNull', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['none'], to: 'c' }) },
    );
  });
  it('a named `@Box | null` param takes it, or null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'maybeNamedGiven', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
    await expectBehavior(script,
      { input: { id: '2', op: 'maybeNamedNull', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['none'], to: 'c' }) },
    );
  });
  it('an `@Box | null` param takes one held in a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'maybeHeld', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
  });
  it('a call on it is the value of an `if`\'s branch: bound, in an `else if`, ending a block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callInIf', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
    await expectBehavior(script,
      { input: { id: '2', op: 'callInElseIf', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['public'], to: 'c' }) },
    );
    await expectBehavior(script,
      { input: { id: '3', op: 'callEndingABlock', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: ['public'], to: 'c' }) },
    );
  });
  it('a public function\'s `@Box | null` param takes it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'toMaybePub', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
  });
  it('an `Actor | null` param takes it, or null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'maybeActorGiven', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['public'], to: 'c' }) },
    );
    await expectBehavior(script,
      { input: { id: '2', op: 'maybeActorNull', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: ['none'], to: 'c' }) },
    );
  });
});

describe('W and @W! are different classes', () => {
  it('@W!() constructs the public class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'public!', from: 'c' } },
      { output: expect.objectContaining({ op: 'note.', to: './svc' }) },
      { output: { id: '1', re: ['public'], 'ty': ['Text'], to: 'c' } },
    );
  });

  it('W() constructs the private class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'private', from: 'c' } },
      { output: { id: '1', re: ['private'], 'ty': ['Text'], to: 'c' } },
    );
  });
});
