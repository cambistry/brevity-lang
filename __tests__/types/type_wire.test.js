import { expectBehavior } from '../helpers.js';

// Wire serialization and ty annotation for typed payloads. A typed value goes
// on the wire as a list (notes/positional-type-fields-2026-11-26.md): its
// positional values, then its present named values in one trailing object:
// `Point(1, 2)` → `[1, 2]`, `Game(true, turn: 5)` → `[true, { turn: 5 }]`.
// A value is whole: a field a construction omits holds its default. A field holding null is
// sent as null, absent not being null: `Game(turn: 3)` → `[null, { turn: 3 }]`. Coming in,
// the positional values are a prefix, and a field the sender omitted takes its default.
//
// The ty channel carries the type tag (`. Name`) per slot, distinguishing
// type values from primitives (Integer/Boolean/Text). The receiving end
// uses the tag to reconstruct the tagged object from the wire payload.

const script = String.raw`
  use Sink = "Sink" as {
    takePoint (p: Point) -> ()
    takeGame (g: Game) -> ()
    takeMixed (n: Integer, p: Point) -> ()
    take (ts: List[T]) -> ()
  }

  type Point(Integer, Integer)
  type Mixed(Integer, Text, Boolean)
  type Game(Boolean?, turn: Integer?)
  type Ranked(Integer, Boolean?, turn: Integer?)
  type Opts(Boolean?, Integer?, k: Integer?)
  type Prefs(Text = "plain", size: Integer = 12, bold: Boolean = false)
  type T(a: Text)

  \ Outbound payload + ty
  @coords = () -> result: Point(1, 2)
  @mixed = () -> result: Mixed(3, "hi", true)
  @gameNamed = () -> result: Game(turn: 3)
  @gameBoth = () -> result: Game(true, turn: 5)
  @ranked = () -> result: Ranked(1, turn: 5)

  \ Inbound payload reconstruction
  @get_x = (p: Point) -> {
    x, ... = ...p
    return result: x
  }
  @get_turn = (g: Game) -> result: (g.turn ?? 0)
  @get_turn_or_99 = (g: Game) -> result: (g.turn ?? 99)
  @readGame = (g: Game) -> {
    started, ... = ...g
    return s: started ?? false, t: g.turn ?? 0
  }

  \ Outbound argument payload + ty
  @fwdPoint = (
    p: Point
  ) -->
    Sink.takePoint(:p)
    return ()
  end @fwdPoint
  @fwdGame = (
    g: Game
  ) -->
    Sink.takeGame(:g)
    return ()
  end @fwdGame
  @fwdMixed = (
    p: Point
  ) -->
    Sink.takeMixed(n: 7, :p)
    return ()
  end @fwdMixed

  \ Null fields, sent as null
  @namedOnly = () -> result: Opts(k: 1)
  @nullFirst = () -> result: Opts(null, 5, k: null)
  @oneOfTwo = () -> result: Opts(true, k: 1)
  @none = () -> result: Opts()
  @prefs = () -> result: Prefs(size: 9)
  @readPrefs = (p: Prefs) -> {
    style, ... = ...p
    return s: style, z: p.size, b: p.bold
  }
  @readOpts = (o: Opts) -> {
    (flag, n) = ...o
    return f: (flag)?, n: (n)?, k: o.k ?? 0
  }

  \ A List of a type
  xs *List[T] = [T(a: "x")]
  @all = () -> xs
  @local = {
    ys List[T] = [T(a: "z"), T(a: "w")]
    return ys
  }
  @send = {
    Sink.take(ts: xs)
    return ()
  }
`;

describe('type wire — outbound payload + ty', () => {
  it('all-required type → positional payload + type tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'coords', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: ':Point' }], re: [{ result: [1, 2] }], to: 'c' } },
    );
  });

  it('all-required type with mixed scalar fields', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'mixed', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: ':Mixed' }], re: [{ result: [3, 'hi', true] }], to: 'c' } },
    );
  });

  it('a null field is sent as null', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'gameNamed', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: ':Game' }], re: [{ result: [null, { turn: 3 }] }], to: 'c' } },
    );
  });

  it('an omitted field goes as its default', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'prefs', from: 'c' } },
      { output: { id: '6', 'ty': [{ result: ':Prefs' }], re: [{ result: ['plain', { size: 9, bold: false }] }], to: 'c' } },
    );
  });

  it('type with optional fields, all present → positional values, then the named object', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'gameBoth', from: 'c' } },
      { output: { id: '4', 'ty': [{ result: ':Game' }], re: [{ result: [true, { turn: 5 }] }], to: 'c' } },
    );
  });

  it('a trailing null positional is sent ahead of the named object', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'ranked', from: 'c' } },
      { output: { id: '5', 'ty': [{ result: ':Ranked' }], re: [{ result: [1, null, { turn: 5 }] }], to: 'c' } },
    );
  });
});

describe('type wire — inbound payload reconstruction', () => {
  it('all-required type: positional payload + type tag rebuilds the tagged value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ p: [1, 2] }], 'get_x'], 'ty': [[{ p: ':Point' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  it('optional-bearing type: a named field reads directly', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[{ g: [{ turn: 7 }] }], 'get_turn'], 'ty': [[{ g: ':Game' }]], from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } },
    );
  });

  it('positional values, then the named object, rebuild both kinds of field', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[{ g: [true, { turn: 7 }] }], 'readGame'], 'ty': [[{ g: ':Game' }]], from: 'c' } },
      { output: { id: '4', 'ty': [{ s: 'Boolean', t: 'Integer' }], re: [{ s: true, t: 7 }], to: 'c' } },
    );
  });

  it('a nullable field the sender omitted reads as null', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[{ g: [] }], 'get_turn_or_99'], 'ty': [[{ g: ':Game' }]], from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 99 }], to: 'c' } },
    );
  });

  it('a field the sender omitted takes its default', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: [[{ p: [{ size: 20 }] }], 'readPrefs'], 'ty': [[{ p: ':Prefs' }]], from: 'c' } },
      { output: { id: '5', 'ty': [{ s: 'Text', z: 'Integer', b: 'Boolean' }], re: [{ s: 'plain', z: 20, b: false }], to: 'c' } },
    );
  });
});

describe('type wire — outbound argument payload + ty', () => {
  // A type value forwarded as a *call argument* serializes to wire form and
  // carries its authority-address tag, exactly like a reply/param slot — not
  // the raw runtime `{__type,…}` object with a bare/null tag. This closes the
  // arg-slot follow-up in notes/type-authority-address-tags-2026-10-26.
  it('forwarded type value → positional payload + authority tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ p: [3, 4] }], 'fwdPoint'], from: 'Tester', 'ty': [[{ p: ':Point' }]] } },
      { output: { id: '1', op: [[{ p: [3, 4] }], 'takePoint'], 'ty': [[{ p: ':Point' }]], to: 'Sink', from: ':fwdPoint' } },
    );
  });

  it('optional-bearing type arg → list payload + authority tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ g: [{ turn: 5 }] }], 'fwdGame'], from: 'Tester', 'ty': [[{ g: ':Game' }]] } },
      { output: { id: '1', op: [[{ g: [null, { turn: 5 }] }], 'takeGame'], 'ty': [[{ g: ':Game' }]], to: 'Sink', from: ':fwdGame' } },
    );
  });

  // The primitive slot stays a bare tag; only the type slot is an address.
  it('primitive args keep bare tags; type arg carries authority tag (mixed)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ p: [3, 4] }], 'fwdMixed'], from: 'Tester', 'ty': [[{ p: ':Point' }]] } },
      { output: { id: '1', op: [[{ n: 7, p: [3, 4] }], 'takeMixed'], 'ty': [[{ n: 'Integer', p: ':Point' }]], to: 'Sink', from: ':fwdMixed' } },
    );
  });
});

// A field holding null is sent as null, in its place: absent is not null
// (notes/object-model-2026-12-02.md). A value is whole, so each of its fields is sent.
describe('type wire — null fields', () => {
  it('named values set: the null positionals go ahead of them', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'namedOnly', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: ':Opts' }], re: [{ result: [null, null, { k: 1 }] }], to: 'c' } },
    );
  });

  it('one positional of two: it, the null, then the named object', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'oneOfTwo', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: ':Opts' }], re: [{ result: [true, null, { k: 1 }] }], to: 'c' } },
    );
  });

  it('every field null: each sent as null', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'none', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: ':Opts' }], re: [{ result: [null, null, { k: null }] }], to: 'c' } },
    );
  });

  it('a null ahead of a value stays in its place, and a null named field is sent', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'nullFirst', from: 'c' } },
      { output: { id: '6', 'ty': [{ result: ':Opts' }], re: [{ result: [null, 5, { k: null }] }], to: 'c' } },
    );
  });

  it('and comes back as it went: each null in its own field', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: [[{ o: [null, 5, { k: null }] }], 'readOpts'], 'ty': [[{ o: ':Opts' }]], from: 'c' } },
      { output: { id: '7', 'ty': [{ f: 'Boolean', n: 'Boolean', k: 'Integer' }], re: [{ f: false, n: true, k: 0 }], to: 'c' } },
    );
  });

  it('a lone named object decodes as named values, its positionals absent', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [[{ o: [{ k: 7 }] }], 'readOpts'], 'ty': [[{ o: ':Opts' }]], from: 'c' } },
      { output: { id: '4', 'ty': [{ f: 'Boolean', n: 'Boolean', k: 'Integer' }], re: [{ f: false, n: false, k: 7 }], to: 'c' } },
    );
  });

  it('one positional, then the named object, decodes each to its own field', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: [[{ o: [true, { k: 7 }] }], 'readOpts'], 'ty': [[{ o: ':Opts' }]], from: 'c' } },
      { output: { id: '5', 'ty': [{ f: 'Boolean', n: 'Boolean', k: 'Integer' }], re: [{ f: true, n: false, k: 7 }], to: 'c' } },
    );
  });
});

// A List of a type goes out as a list, each element in the wire form one value of the type
// has: `[T(a: "x")]` → `[[{ a: 'x' }]]`, tagged `List[T]`.
describe('type wire — a List of a type', () => {
  it('replied from a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'all', from: 'c' } },
      { output: { id: '1', re: [[[{ a: 'x' }]]], ty: [['%t', 'List', [':T']]], to: 'c' } },
    );
  });

  it('replied from a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', from: 'c' } },
      { output: { id: '1', re: [[[{ a: 'z' }], [{ a: 'w' }]]], ty: [['%t', 'List', [':T']]], to: 'c' } },
    );
  });

  it('sent as an arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'send', from: 'c' } },
      { output: { id: '1', op: [[{ ts: [[{ a: 'x' }]] }], 'take'], ty: [[{ ts: ['%t', 'List', [':T']] }]], to: 'Sink', from: ':send' } },
    );
  });
});
