import { extract } from '../../index.js';

// A public class is named `@Pub` in its own file, and is part of the file's doc.

// The runtime cases but those of "Box and @Box are different classes", whose doc is checked whole.
const script = String.raw`
  use Svc = "./svc" as {
    note. () => .
  }

  \ A public class in its own file
  @Five = () -> *{
    @one = { return 5 }
  }
  @PubArg = (n Integer) -> *{
    @get = { return n }
  }
  @Base = () -> *{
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

  @Box = () -> *{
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

  Box = () -> *{
    @who = { return "private" }
    @pair = { return (self, 5) }
    @get = { return 7 }
  }

  \ A class named with '!' writes while constructing: here it tells 'Svc'.
  @Pub! = () -> *{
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
  @W! = () -> *{
    Svc.note...
    @who = { return "public" }
  }

  W = () -> *{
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

describe('passing an actor to a function', () => {
  it('the doc names the param\'s type without its @', () => {
    expect(extract(script).interface.service.public.takes).toEqual(['=f', { args: ['&', ':Box'], re: 'Text', writes: false }]);
  });
});
