import { expectBehavior, expectActorBehavior, createActor, compileSource } from '../helpers.js';
import { extract } from '../../index.js';

// A type belongs to the actor whose constructor block declares it. Inside that
// actor it is bare; elsewhere it is reached through `::` on the actor or its
// class. Its tag names the class path after the authority: `. W X`.
// See notes/type-keyword-and-actor-scoped-types-2026-11-13.md.

// One script for the two in-file describes.
const inFile = String.raw`
    term X(Integer)
    W = *{
      term X(Integer)
      @make = () -> X(1)
    }
    S = actor {
      term Widget(Text, Text)
    }
    A = *{
      B = *{
        term Y(Integer)
      }
    }
    @byClass = () -> result: W::X(2)
    @byActor = {
      w = W()
      return result: w::X(3)
    }
    @bySingleton = () -> result: S::Widget("a", "b")
    @nested = () -> result: A::B::Y(4)
    @inside = {
      w = W()
      p W::X = w.make()
      (n) = ...p
      return result: n
    }
    @read = (p: W::X) -> {
      (n) = ...p
      return result: n
    }

    \ Types of one name in different actors.
    V = *{
      term X(Integer, Integer)
    }
    @file = () -> result: X(1)
    @w = () -> result: W::X(2)
    @v = () -> result: V::X(3, 4)
    @same = {
      w = W()
      a W::X = w.make()
      b W::X = W::X(1)
      return result: a == b
    }
    @differ = () -> result: X(1) == W::X(1)
    @readW = (p: W::X) -> {
      (n) = ...p
      return result: n
    }
    @readV = (p: V::X) -> {
      (n, m) = ...p
      return result: m
    }
`;

describe('a type declared in a class', () => {
  const script = inFile;

  it('is constructed through its class, and tagged with the class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byClass', from: 'c' } },
      { output: { id: '1', ty: [{ result: ':~W:X' }], re: [{ result: [2] }], to: 'c' } },
    );
  });

  it('is constructed through an actor of the class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byActor', from: 'c' } },
      { output: { id: '1', ty: [{ result: ':~W:X' }], re: [{ result: [3] }], to: 'c' } },
    );
  });

  it('is constructed through a singleton', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bySingleton', from: 'c' } },
      { output: { id: '1', ty: [{ result: ':~S:Widget' }], re: [{ result: ['a', 'b'] }], to: 'c' } },
    );
  });

  it('is reached through nested classes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', from: 'c' } },
      { output: { id: '1', ty: [{ result: ':~A:~B:Y' }], re: [{ result: [4] }], to: 'c' } },
    );
  });

  it('is bare inside the class, and comes back to the file as the class\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inside', from: 'c' } },
      { output: { id: '1', re: [{ result: 1 }], ty: [{ result: 'Integer' }], to: 'c' } },
    );
  });

  it('decodes a param annotated with the class\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ p: [5] }], 'read'], ty: [[{ p: ':~W:X' }]], from: 'c' } },
      { output: { id: '1', re: [{ result: 5 }], ty: [{ result: 'Integer' }], to: 'c' } },
    );
  });

  it('goes in the class\'s entry in the service document', () => {
    const { interface: iface } = extract(`
      term P(Integer)
      @W = *{
        term X(Integer)
        @get = () -> X(1)
      }
      @S = actor {
        term Widget(Text, Text)
      }
      Q = *{
        term Hidden(Integer)
      }
    `);
    expect(iface.service).toEqual({
      types: { ':P': ['Integer'] },
      ':S': { types: { ':Widget': ['Text', 'Text'] } },
      ':W': {
        public: { $new: [{ re: [':W'], writes: false }] },
        types: { ':X': ['Integer'] },
        instance: { public: { get: [{ re: [':W:X'], writes: false }] } },
      },
    });
  });
});

// Each type is known by its address, so two of one bare name are two types.
describe('types of one name in different actors', () => {
  const script = inFile;

  it('each is tagged with its own address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'file', from: 'c' } },
      { output: { id: '1', ty: [{ result: ':X' }], re: [{ result: [1] }], to: 'c' } },
      { input: { id: '2', op: 'w', from: 'c' } },
      { output: { id: '2', ty: [{ result: ':~W:X' }], re: [{ result: [2] }], to: 'c' } },
      { input: { id: '3', op: 'v', from: 'c' } },
      { output: { id: '3', ty: [{ result: ':~V:X' }], re: [{ result: [3, 4] }], to: 'c' } },
    );
  });

  it('values of one type are equal, and of two types are not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'same', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Boolean' }], re: [{ result: true }], to: 'c' } },
      { input: { id: '2', op: 'differ', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Boolean' }], re: [{ result: false }], to: 'c' } },
    );
  });

  it('a param takes its own type, and refuses the other', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ p: [5, 6] }], 'readV'], ty: [[{ p: ':~V:X' }]], from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Integer' }], re: [{ result: 6 }], to: 'c' } },
      { input: { id: '2', op: [[{ p: [5] }], 'readW'], ty: [[{ p: ':~W:X' }]], from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } },
      { input: { id: '3', op: [[{ p: [5, 6] }], 'readW'], ty: [[{ p: ':~V:X' }]], from: 'c' } },
      { output: expect.objectContaining({ id: '3', to: 'c', ex: expect.anything() }) },
    );
  });
});

// One script for the two describes of other files' types.
const remotes = [
  { path: './svc', service: {
    public: { origin: [{ re: [':Point'], writes: false }] },
    types: { ':Point': ['Integer', 'Integer'] },
    ':W': {
      public: { $new: [{ re: [':W'], writes: false }] },
      types: { ':X': ['Integer'] },
      instance: { public: { get: [{ re: [':W:X'], writes: false }] } },
    },
  } },
  { path: './geo', service: {
    public: { origin: [{ re: [':Point'], writes: false }] },
    types: { ':Point': ['Integer', 'Integer', 'Integer'] },
  } },
];
const services = String.raw`
    use Svc = "./svc"
    use Geo = "./geo"
    @point = () -> result: Svc::Point(1, 2)
    @classType = () -> result: Svc::W::X(4)
    @got = {
      w = Svc.W()
      p w::X = w.get()
      (n) = ...p
      return result: n
    }

    \ Types of one name in two services.
    @svc = () -> result: Svc::Point(1, 2)
    @geo = () -> result: Geo::Point(1, 2, 3)
    @fromSvc = {
      p Svc::Point = Svc.origin()
      (x, y) = ...p
      return result: y
    }
    @fromGeo = {
      p Geo::Point = Geo.origin()
      (lat, lon, alt) = ...p
      return result: alt
    }
`;

describe('a type of another file, reached through the service', () => {
  const script = services;
  const compileOptions = { remotes };

  it('is constructed without importing it', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'point', from: 'c' } },
      { output: { id: '1', ty: [{ result: './svc:Point' }], re: [{ result: [1, 2] }], to: 'c' } },
    );
  });

  it('declared in one of its classes, is tagged with that class', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'classType', from: 'c' } },
      { output: { id: '1', ty: [{ result: './svc:W:X' }], re: [{ result: [4] }], to: 'c' } },
    );
  });

  it('is decoded from a reply, reached through the actor', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'got', from: 'c' } },
      { output: expect.objectContaining({ op: '$new', to: './svc:W' }) },
      { input: { id: '1', re: ['#<./svc:W:1>'], ty: ['./svc:W'], from: './svc' } },
      { output: expect.objectContaining({ op: 'get', to: './svc:W:1' }) },
      { input: { id: '2', re: [[7]], ty: ['./svc:W:X'], from: './svc:W:1' } },
      { output: { id: 'x', re: [{ result: 7 }], ty: [{ result: 'Integer' }], to: 'c' } },
    );
  });
});

// Two services' types of one name are two types: each is known by its address.
describe('types of one name in two services', () => {
  const script = services;
  const compileOptions = { remotes };

  it('each is tagged with its own authority', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'svc', from: 'c' } },
      { output: { id: '1', ty: [{ result: './svc:Point' }], re: [{ result: [1, 2] }], to: 'c' } },
      { input: { id: '2', op: 'geo', from: 'c' } },
      { output: { id: '2', ty: [{ result: './geo:Point' }], re: [{ result: [1, 2, 3] }], to: 'c' } },
    );
  });

  it('each decodes with its own fields, from its source tag', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'fromGeo', from: 'c' } },
      { output: expect.objectContaining({ op: 'origin', to: './geo' }) },
      { input: { id: '1', re: [[7, 8, 9]], ty: ['./geo:Point'], from: './geo' } },
      { output: { id: 'a', re: [{ result: 9 }], ty: [{ result: 'Integer' }], to: 'c' } },
      { input: { id: 'b', op: 'fromSvc', from: 'c' } },
      { output: expect.objectContaining({ op: 'origin', to: './svc' }) },
      { input: { id: '2', re: [[5, 6]], ty: ['./svc:Point'], from: './svc' } },
      { output: { id: 'b', re: [{ result: 6 }], ty: [{ result: 'Integer' }], to: 'c' } },
    );
  });

  // A dependency's local name is the file's own: on the wire, a tag spelled with it
  // names no type, so it is read as any unknown tag is (here: by the binding's
  // declared type).
  it.each([['the local alias', 'Geo:Point'], ['an unknown authority', './nope:Nothing']])('a tag spelled with %s is unknown', async (_, tag) => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'fromGeo', from: 'c' } },
      { output: expect.objectContaining({ op: 'origin', to: './geo' }) },
      { input: { id: '1', re: [[7, 8, 9]], ty: [tag], from: './geo' } },
      { output: { id: 'a', re: [{ result: 9 }], ty: [{ result: 'Integer' }], to: 'c' } },
    );
  });
});

describe('reaching a type: errors', () => {

  it('a type and a class of the same name in one actor', () => {
    expect(() => compileSource('term Box(Integer)\n@Box = *{}\n@go = () -> 1\n')).toThrow(/^'Box' is declared as both a type and a class$/);
  });

  it('a class\'s type, bare outside the class', () => {
    expect(() => compileSource(`
      W = *{
        term X(Integer)
        @get = () -> 1
      }
      @go = () -> X(1)
    `)).toThrow(/^'X' is a type of 'W' — reach it as 'W::X'$/);
  });

  it('a type reached with a dot', () => {
    expect(() => compileSource(`
      W = *{
        term X(Integer)
        @get = () -> 1
      }
      @go = {
        w = W()
        return w.X(1)
      }
    `)).toThrow(/^'X' is a type, not a message — 'w::X'$/);
  });

  it('a type annotation with a dot', () => {
    expect(() => compileSource(`
      W = *{
        term X(Integer)
        @get = () -> 1
      }
      @go = (p W.X) -> 1
    `)).toThrow(/^Unexpected '\.' in type 'W\.X' \(line 6\)$/);
  });

  it('a type as a value', () => {
    expect(() => compileSource(`
      W = *{
        term X(Integer)
        @get = () -> 1
      }
      @go = {
        t = W::X
        return 1
      }
    `)).toThrow(/^'W::X' is a type, not a value$/);
  });

  it('an actor whose class is not known', () => {
    expect(() => compileSource(`
      W = *{
        term X(Integer)
        @get = () -> 1
      }
      f = (a Anything) -> {
        return a::X(1)
      }
      @go = () -> f(1)
    `)).toThrow(/^Can't tell the class of 'a' in 'a::X'$/);
  });

  it('a class without that type', () => {
    expect(() => compileSource(`
      W = *{
        term X(Integer)
        @get = () -> 1
      }
      @go = () -> W::Nope(1)
    `)).toThrow(/^'W' has no type 'Nope'$/);
  });

  it('two types of one name in one class', () => {
    expect(() => compileSource(`W = *{\n  term X(Integer)\n  term X(Integer)\n}\n@go = () -> 1\n`)).toThrow(/Duplicate type declaration: 'W::X'/);
  });

  it('`::Name (…)` in a class body', () => {
    expect(() => compileSource('W = *{\n  ::X (n Integer)\n}\n')).toThrow(/^Unexpected '::' \(line \d+\)$/);
  });
});
