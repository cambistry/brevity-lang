import { createActor, expectActorBehavior, expectBehavior, compileSource } from '../helpers.js';
import { extract } from '../../index.js';

describe('type coercion — runtime', () => {
  const script = String.raw`
    use Counter = "/services/counter" as {
      get () -> (count: Integer)
    } | Integer
    use Store = "/services/store" as {
      ping. () => .
    } | Integer | Text
    use Service = "./service" as () -> *{
      ping. () => .
    } | Integer | Text
    use Svc = "/s" as {
      text () -> (Text)
      int () -> (Integer)
      float () -> (Float)
      take (Float) -> (Float)
      field () -> (a: Integer)
      any () -> (Anything)
    }
    use Listing = "./svc" as {
      get () -> (List[Integer])
      maybe () -> (List[Integer] | null)
    }

    \ type coercion — declared in the header

    @counterInt = () -->
      n Integer = Counter
      return n as Integer
    end @counterInt

    @storeInt = () -->
      n Integer = Store
      return n as Integer
    end @storeInt

    @storeText = () -->
      t Text = Store
      return t as Text
    end @storeText

    @serviceInt = () -->
      n Integer = Service()
      return n as Integer
    end @serviceInt

    @serviceText = () -->
      t Text = Service()
      return t as Text
    end @serviceText

    \ as — values in this file
    Answer = () -> *{
      as Integer = () -> 42
    }

    NoClauses = () -> *{
      @ping = () -> pong: "ok"
    }

    Liar = (v Anything) -> *{
      as Integer = () -> v
    }

    mixed = (b Boolean) -> {
      if b { return 1 }
      return "x"
    }
    oneValue = { return 1 }
    oneNamed = { return a: 1 }
    twoValues = { return 1, 2 }

    @integerAsFloat = {
      x = 1 as Float
      return r: x / 2
    }
    @integerAsDecimal = {
      x = 1 as Decimal
      return r: x + 0.5
    }
    @textAsBlob = {
      t Text = "héllo"
      b Blob = t as Blob
      return r: Blob.size(b)
    }
    @sameType = {
      x = 42 as Integer
      return r: x + 1
    }

    @paramBound = (v Integer | Text) -> {
      x Integer = v as Integer
      return r: x + 1
    }
    @paramReturned = (v Integer | Text) -> {
      return v as Integer
    }
    @paramUnion = (v Integer | Text | Boolean) -> {
      x Integer | Text = v as Integer | Text
      return r: "ok"
    }
    @paramTyped = (v Integer) -> {
      return r: v + 1
    }

    @callBound = (b Boolean) -> {
      x Integer = mixed(b) as Integer
      return r: x + 1
    }
    @callUnused = {
      y = mixed(false) as Integer
      return r: y
    }
    @callReturned = {
      return mixed(false) as Integer
    }

    @actorReturned = {
      c = Answer()
      return c as Integer
    }
    @actorBound = {
      c = Answer()
      n Integer = c as Integer
      return r: n + 1
    }
    @actorWrongClause = {
      c = Answer()
      n Text = c
      return r: n
    }
    @actorNoClauses = {
      c = NoClauses()
      n Integer = c
      return r: n
    }
    @actorLies = {
      c = Liar("x")
      n Integer = c
      return r: n
    }

    @soleValue = {
      x = oneValue()
      return r: x
    }

    \ as — remote replies
    term Point(x: Integer, y: Integer)

    @overDoc = {
      x Integer = Svc.text() as Integer
      return r: x + 1
    }
    @bare = {
      x Integer = Svc.int()
      return r: x + 1
    }
    @destructured = {
      :a Integer = Svc.field()
      return r: a
    }
    @floatBare = {
      x Float = Svc.float()
      return r: x / 2
    }
    @floatField = { return r: Svc.float() }
    @floatArgField = { return r: Svc.take(4e0) }
    @intTextFields = { return i: Svc.int(), t: Svc.text() }
    @lambdaFloatField = {
      f = () -> { return r: Svc.float() }
      return f()
    }
    @lambdaFields = {
      f = () -> { return i: Svc.int(), t: Svc.text() }
      return f()
    }
    @floatAsInteger = {
      x Integer = Svc.float() as Integer
      return r: x + 1
    }
    @point = {
      p Point = Svc.any() as Point
      return r: (p.x + p.y) as Integer
    }

    \ as, then ??

    @thenDefault = (a Anything, d Text) -> {
      x Text = a as Text? ?? d
      return x
    }
    @grouped = (a Anything, d Text) -> {
      x Text = (a as Text?) ?? d
      return x
    }
    @right = (t Text?, a Anything) -> {
      x Text = t ?? a as Text
      return x
    }

    \ a List from a remote

    @list = {
      xs List[Integer] = Listing.get()
      return List.size(xs)
    }
    @maybe = {
      xs List[Integer] | null = Listing.maybe()
      return 1
    }
  `;

  // ── Asking an actor: a typed bind sends `{ $as: Type }` ─────────────────────

  it('type coercion — declared in the header — service ref — sends [Integer, as] and replies with the value', async () => {
    await expectBehavior(script,
      { input: { id: '99', op: 'counterInt', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: { $as: 'Integer' }, ty: 'Type', to: '/services/counter' }) },
      { input: { id: '1', re: 42, 'ty': 'Integer' } },
      { output: { id: '99', re: 42, 'ty': 'Integer', to: 'caller' } },
    );
  });

  it('type coercion — declared in the header — service ref with several as types — sends the bound type', async () => {
    await expectBehavior(script,
      { input: { id: '99', op: 'storeInt', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $as: 'Integer' }, ty: 'Type', to: '/services/store' }) },
    );
    await expectBehavior(script,
      { input: { id: '99', op: 'storeText', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $as: 'Text' }, ty: 'Type', to: '/services/store' }) },
    );
  });

  it('type coercion — declared in the header — class ref, one step — new, then [Integer, as]', async () => {
    await expectBehavior(script,
      { input: { id: '99', op: 'serviceInt', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: '$new', to: './service' }) },
      { input: { id: '1', re: '#<./service:1>', 'ty': './service', fr: './service' } },
      { output: expect.objectContaining({ id: '2', op: { $as: 'Integer' }, ty: 'Type', to: './service:1' }) },
      { input: { id: '2', re: 42, 'ty': 'Integer' } },
      { output: { id: '99', re: 42, 'ty': 'Integer', to: 'caller' } },
    );
  });

  it('type coercion — declared in the header — class ref, one step — new, then [Text, as]', async () => {
    await expectBehavior(script,
      { input: { id: '99', op: 'serviceText', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: '$new', to: './service' }) },
      { input: { id: '1', re: '#<./service:1>', 'ty': './service', fr: './service' } },
      { output: expect.objectContaining({ id: '2', op: { $as: 'Text' }, ty: 'Type', to: './service:1' }) },
      { input: { id: '2', re: 'hello', 'ty': 'Text' } },
      { output: { id: '99', re: 'hello', 'ty': 'Text', to: 'caller' } },
    );
  });

  describe('lossless renderings', () => {
    it('as — values in this file — Integer as Float changes later arithmetic', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'integerAsFloat', fr: 'c' } },
        { output: { id: '1', re: { r: 0.5 }, 'ty': { r: 'Float' }, to: 'c' } },
      );
    });
    it('as — values in this file — Integer as Decimal', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'integerAsDecimal', fr: 'c' } },
        { output: { id: '1', re: { r: 1.5 }, 'ty': { r: 'Decimal' }, to: 'c' } },
      );
    });
    it('as — values in this file — Text as Blob reads bytes', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'textAsBlob', fr: 'c' } },
        { output: { id: '1', re: { r: 6 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — values in this file — the same type leaves the value alone', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'sameType', fr: 'c' } },
        { output: { id: '1', re: { r: 43 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
  });

  describe('a param', () => {
    it('as — values in this file — bound, holding the type', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { paramBound: 41 }, 'ty': 'Integer', fr: 'c' } },
        { output: { id: '1', re: { r: 42 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — values in this file — bound, holding another type', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { paramBound: 'x' }, 'ty': 'Text', fr: 'c' } },
        { output: { id: '1', ex: { 'paramBound': 'as Integer: got Text' }, to: 'c' } },
      );
    });
    it('as — values in this file — returned, holding the type', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { paramReturned: 41 }, 'ty': 'Integer', fr: 'c' } },
        { output: { id: '1', re: 41, 'ty': 'Integer', to: 'c' } },
      );
    });
    it('as — values in this file — returned, holding another type', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { paramReturned: 'x' }, 'ty': 'Text', fr: 'c' } },
        { output: { id: '1', ex: { 'paramReturned': 'as Integer: got Text' }, to: 'c' } },
      );
    });
    it('as — values in this file — a union takes any member', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { paramUnion: 'x' }, 'ty': 'Text', fr: 'c' } },
        { output: { id: '1', re: { r: 'ok' }, 'ty': { r: 'Text' }, to: 'c' } },
      );
    });
    it('as — values in this file — a union fails on anything else', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { paramUnion: true }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '1', ex: { 'paramUnion': 'as Integer | Text: got Boolean' }, to: 'c' } },
      );
    });
    it('as — values in this file — a typed param whose tag lies', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { paramTyped: 'x' }, 'ty': 'Integer', fr: 'c' } },
        { output: { id: '1', ex: { 'paramTyped': 'as Integer: got Text' }, to: 'c' } },
      );
    });
  });

  describe('a local call', () => {
    it('as — values in this file — the path that holds', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { callBound: true }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '1', re: { r: 2 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — values in this file — the path that fails, before later code', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { callBound: false }, 'ty': 'Boolean', fr: 'c' } },
        { output: { id: '1', ex: { 'callBound': 'as Integer: got Text' }, to: 'c' } },
      );
    });
    it('as — values in this file — fails with no arithmetic after it', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'callUnused', fr: 'c' } },
        { output: { id: '1', ex: { 'callUnused': 'as Integer: got Text' }, to: 'c' } },
      );
    });
    it('as — values in this file — fails on return', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'callReturned', fr: 'c' } },
        { output: { id: '1', ex: { 'callReturned': 'as Integer: got Text' }, to: 'c' } },
      );
    });
  });

  describe('an actor', () => {
    it('as — values in this file — c as T asks the actor', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'actorReturned', fr: 'c' } },
        { output: { id: '1', re: 42, 'ty': 'Integer', to: 'c' } },
      );
    });
    it('as — values in this file — n T = c as T asks the actor', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'actorBound', fr: 'c' } },
        { output: { id: '1', re: { r: 43 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — values in this file — no clause for the type fails', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'actorWrongClause', fr: 'c' } },
        { output: { id: '1', ex: { 'actorWrongClause': 'error' }, to: 'c' } },
      );
    });
    it('as — values in this file — no clauses at all fails', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'actorNoClauses', fr: 'c' } },
        { output: { id: '1', ex: { 'actorNoClauses': 'error' }, to: 'c' } },
      );
    });
    it('as — values in this file — a clause that renders the wrong type fails', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'actorLies', fr: 'c' } },
        { output: { id: '1', ex: { 'actorLies': 'as Integer: got Text' }, to: 'c' } },
      );
    });
  });

  describe('a tuple', () => {
    it('as — values in this file — an untyped bind takes a sole positional', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'soleValue', fr: 'c' } },
        { output: { id: '1', re: { r: 1 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — values in this file — an untyped bind of a named reply is refused', () => {
      expect(() => compileSource(`
        oneNamed = { return a: 1 }
        @soleNamed = {
          x = oneNamed()
          return r: x
        }
      `)).toThrow("'x' needs a type: nothing gives its value one. Write it: 'x T = …'");
    });
    it('as — values in this file — an untyped bind of two positionals is refused', () => {
      expect(() => compileSource(`
        twoValues = { return 1, 2 }
        @soleOfTwo = {
          x = twoValues()
          return r: x
        }
      `)).toThrow("'twoValues()' replies 2 values, and a bind takes one. Take them apart: 'a, b = …'");
    });
    it('as — values in this file — an untyped bind of three positionals is refused by their count', () => {
      expect(() => compileSource(`
        threeValues = () -> (1, 2, 3)
        @soleOfThree = {
          x = threeValues()
          return r: x
        }
      `)).toThrow("'threeValues()' replies 3 values, and a bind takes one. Take them apart: 'a, b, c = …'");
    });
    it('as — values in this file — an untyped bind of a varying count takes the first, written', () => {
      expect(() => compileSource(`
        vary = (n Integer) -> {
          if n == 0 { return 1 }
          return 1, 2
        }
        @soleOfVary = (n Integer) -> {
          x = vary(n)
          return r: x
        }
      `)).toThrow("'vary()' replies 1 or 2 values, and a bind takes one. Take the first: 'a, ... = …'");
    });
    it('as — values in this file — as a shape binds no reply of two positionals', () => {
      expect(() => compileSource(`
        twoValues = { return 1, 2 }
        @whole = {
          x = twoValues() as (Integer, Integer)
          return ...x
        }
      `)).toThrow("a bind takes one value, and 'as' a tuple shape makes no several values one");
    });
    it('as — values in this file — as a shape binds no named reply', () => {
      expect(() => compileSource(`
        oneNamed = { return a: 1 }
        @named = {
          x = oneNamed() as (a: Integer)
          return r: x
        }
      `)).toThrow("a bind takes one value, and 'as' a tuple shape makes no several values one");
    });
  });

  describe('as, against a document', () => {
    it('as — remote replies — a reply of the document type fails', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'overDoc', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'text', to: '/s' }) },
        { input: { id: '1', re: 'x', 'ty': 'Text' } },
        { output: { id: '99', ex: { 'overDoc': 'as Integer: got Text' }, to: 'c' } },
      );
    });
    it('as — remote replies — a reply of the claimed type passes', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'overDoc', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'text', to: '/s' }) },
        { input: { id: '1', re: 41, 'ty': 'Integer' } },
        { output: { id: '99', re: { r: 42 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
  });

  describe('a bare annotation is checked too', () => {
    it('as — remote replies — the reply matches', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'bare', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'int', to: '/s' }) },
        { input: { id: '1', re: 41, 'ty': 'Integer' } },
        { output: { id: '99', re: { r: 42 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — remote replies — the document is wrong', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'bare', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'int', to: '/s' }) },
        { input: { id: '1', re: 'x', 'ty': 'Text' } },
        { output: { id: '99', ex: { 'bare': 'as Integer: got Text' }, to: 'c' } },
      );
    });
    it('as — remote replies — the tag lies', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'bare', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'int', to: '/s' }) },
        { input: { id: '1', re: 'x', 'ty': 'Integer' } },
        { output: { id: '99', ex: { 'bare': 'as Integer: got Text' }, to: 'c' } },
      );
    });
    it('as — remote replies — a destructured field is wrong', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'destructured', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'field', to: '/s' }) },
        { input: { id: '1', re: { a: 'x' }, 'ty': { a: 'Integer' } } },
        { output: { id: '99', ex: { 'destructured': 'as Integer: got Text' }, to: 'c' } },
      );
    });
  });

  describe('numbers', () => {
    it('as — remote replies — a Float that arrives as a whole number', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'floatBare', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'float', to: '/s' }) },
        { input: { id: '1', re: 3, 'ty': 'Float' } },
        { output: { id: '99', re: { r: 1.5 }, 'ty': { r: 'Float' }, to: 'c' } },
      );
    });
    it('a remote call replying a Float, as a reply\'s field; and given a Float', async () => {
      await expectBehavior(script,
        { input: { id: '98', op: 'floatField', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'float', to: '/s' }) },
        { input: { id: '1', re: 2.5, 'ty': 'Float' } },
        { output: { id: '98', re: { r: 2.5 }, 'ty': { r: 'Float' }, to: 'c' } },
        { input: { id: '99', op: 'floatArgField', fr: 'c' } },
        { output: expect.objectContaining({ id: '2', op: { take: 4 }, ty: 'Float', to: '/s' }) },
        { input: { id: '2', re: 4.5, 'ty': 'Float' } },
        { output: { id: '99', re: { r: 4.5 }, 'ty': { r: 'Float' }, to: 'c' } },
      );
    });
    it('a remote call as a reply\'s field in a lambda, and two', async () => {
      await expectBehavior(script,
        { input: { id: '96', op: 'lambdaFloatField', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'float', to: '/s' }) },
        { input: { id: '1', re: 2.5, 'ty': 'Float' } },
        { output: { id: '96', re: { r: 2.5 }, 'ty': { r: 'Float' }, to: 'c' } },
        { input: { id: '95', op: 'lambdaFields', fr: 'c' } },
        { output: expect.objectContaining({ id: '2', op: 'int', to: '/s' }) },
        { input: { id: '2', re: 3, 'ty': 'Integer' } },
        { output: expect.objectContaining({ id: '3', op: 'text', to: '/s' }) },
        { input: { id: '3', re: 'x', 'ty': 'Text' } },
        { output: { id: '95', re: { i: 3, t: 'x' }, 'ty': { i: 'Integer', t: 'Text' }, to: 'c' } },
      );
    });
    it('remote calls replying an Integer and a Text, as a reply\'s fields', async () => {
      await expectBehavior(script,
        { input: { id: '97', op: 'intTextFields', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'int', to: '/s' }) },
        { input: { id: '1', re: 3, 'ty': 'Integer' } },
        { output: expect.objectContaining({ id: '2', op: 'text', to: '/s' }) },
        { input: { id: '2', re: 'x', 'ty': 'Text' } },
        { output: { id: '97', re: { i: 3, t: 'x' }, 'ty': { i: 'Integer', t: 'Text' }, to: 'c' } },
      );
    });
    it('as — remote replies — a whole Float as Integer', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'floatAsInteger', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'float', to: '/s' }) },
        { input: { id: '1', re: 3, 'ty': 'Float' } },
        { output: { id: '99', re: { r: 4 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — remote replies — a fractional Float as Integer', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'floatAsInteger', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'float', to: '/s' }) },
        { input: { id: '1', re: 1.5, 'ty': 'Float' } },
        { output: { id: '99', ex: { 'floatAsInteger': 'as Integer: got Float' }, to: 'c' } },
      );
    });
  });

  describe('a Type', () => {
    it('as — remote replies — a named reply with the fields passes', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'point', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'any', to: '/s' }) },
        { input: { id: '1', re: { x: 1, y: 2 }, 'ty': { x: 'Integer', y: 'Integer' } } },
        { output: { id: '99', re: { r: 3 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — remote replies — extra fields are dropped', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'point', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'any', to: '/s' }) },
        { input: { id: '1', re: { x: 1, y: 2, z: 3 }, 'ty': { x: 'Integer', y: 'Integer', z: 'Integer' } } },
        { output: { id: '99', re: { r: 3 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — remote replies — a tagged value passes', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'point', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'any', to: '/s' }) },
        { input: { id: '1', re: { x: 1, y: 2 }, 'ty': ':Point' } },
        { output: { id: '99', re: { r: 3 }, 'ty': { r: 'Integer' }, to: 'c' } },
      );
    });
    it('as — remote replies — a missing field fails', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'point', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'any', to: '/s' }) },
        { input: { id: '1', re: { x: 1 }, 'ty': { x: 'Integer' } } },
        { output: { id: '99', ex: { 'point': 'as Point: got a tuple' }, to: 'c' } },
      );
    });
    it('as — remote replies — a wrong field fails', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'point', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'any', to: '/s' }) },
        { input: { id: '1', re: { x: 1, y: 'no' }, 'ty': { x: 'Integer', y: 'Text' } } },
        { output: { id: '99', ex: { 'point': 'as Point: got a tuple' }, to: 'c' } },
      );
    });
    it('as — remote replies — a scalar fails', async () => {
      await expectBehavior(script,
        { input: { id: '99', op: 'point', fr: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'any', to: '/s' }) },
        { input: { id: '1', re: 'x', 'ty': 'Text' } },
        { output: { id: '99', ex: { 'point': 'as Point: got Text' }, to: 'c' } },
      );
    });
  });

  // `as` binds tighter than `??` and looser than arithmetic and comparison: `a as T? ?? d`
  // coerces, then defaults; `(a as T)` is a value anywhere; `d ?? a as T` coerces `a`.
  describe('as — then ??', () => {

    it('a value as a nullable type, then its default', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { thenDefault: [null, 'd'] }, ty: ['null', 'Text'], fr: 'c' } },
        { output: { id: '1', re: 'd', ty: 'Text', to: 'c' } },
        { input: { id: '2', op: { thenDefault: ['a', 'd'] }, ty: ['Text', 'Text'], fr: 'c' } },
        { output: { id: '2', re: 'a', ty: 'Text', to: 'c' } },
        { input: { id: '3', op: { thenDefault: [7, 'd'] }, ty: ['Integer', 'Text'], fr: 'c' } },
        { output: { id: '3', ex: { thenDefault: 'as Text | null: got Integer' }, to: 'c' } },
      );
    });

    it('in parens', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { grouped: [null, 'd'] }, ty: ['null', 'Text'], fr: 'c' } },
        { output: { id: '1', re: 'd', ty: 'Text', to: 'c' } },
        { input: { id: '2', op: { grouped: ['a', 'd'] }, ty: ['Text', 'Text'], fr: 'c' } },
        { output: { id: '2', re: 'a', ty: 'Text', to: 'c' } },
      );
    });

    it('on the right of ??, the default\'s', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { right: [null, 'b'] }, ty: ['null', 'Text'], fr: 'c' } },
        { output: { id: '1', re: 'b', ty: 'Text', to: 'c' } },
      );
    });

    it('groups as written: the operand before ?? is the one coerced', () => {
      const { ast } = extract(`
        @f = (a Anything, b Integer, d Integer) -> {
          x Integer = a + b as Integer? ?? d
          return x
        }
      `);
      const fn = ast.actors[0].functions.find(f => f.name === '@f');
      expect(fn.body[0].value).toMatchObject({ type: 'BinaryExpr', op: '??', left: { type: 'BinaryExpr', op: '+', attestedAsEnc: ['%or', 'Integer', null] } });
    });
  });

  // A List from another actor is checked as it arrives, where null and [] differ:
  // a null isn't a List, [] is, and a List that may be null takes either.
  describe('a List from a remote', () => {
    it('a null fails as a List', async () => {
      const actor = await createActor(script);
      await expectActorBehavior(actor,
        { input: { id: '99', op: 'list', fr: 'caller' } },
        { output: expect.objectContaining({ op: 'get', to: './svc' }) },
        { input: { id: '1', re: null, ty: 'null' } },
        { output: { id: '99', ex: { list: 'as List[Integer]: got null' }, to: 'caller' } },
      );
    });

    it('[] is a List', async () => {
      const actor = await createActor(script);
      await expectActorBehavior(actor,
        { input: { id: '99', op: 'list', fr: 'caller' } },
        { output: expect.objectContaining({ op: 'get', to: './svc' }) },
        { input: { id: '1', re: [], ty: ['%t', 'List'] } },
        { output: { id: '99', re: 0, ty: 'Integer', to: 'caller' } },
      );
    });

    it('a List that may be null takes null and []', async () => {
      const actor = await createActor(script);
      await expectActorBehavior(actor,
        { input: { id: '99', op: 'maybe', fr: 'caller' } },
        { output: expect.objectContaining({ op: 'maybe', to: './svc' }) },
        { input: { id: '1', re: null, ty: 'null' } },
        { output: { id: '99', re: 1, ty: 'Integer', to: 'caller' } },
      );
      const other = await createActor(script);
      await expectActorBehavior(other,
        { input: { id: '98', op: 'maybe', fr: 'caller' } },
        { output: expect.objectContaining({ op: 'maybe', to: './svc' }) },
        { input: { id: '1', re: [], ty: ['%t', 'List'] } },
        { output: { id: '98', re: 1, ty: 'Integer', to: 'caller' } },
      );
    });
  });
});

describe('type coercion — documents supplied through options.remotes', () => {
  const script = `
    use Counter = "/services/counter"
    use Store = "/services/store"
    use Service = "./service"

    @counterInt = () -->
      n Integer = Counter
      return n as Integer
    end @counterInt

    @storeInt = () -->
      n Integer = Store
      return n as Integer
    end @storeInt

    @storeText = () -->
      t Text = Store
      return t as Text
    end @storeText

    @serviceInt = () -->
      n Integer = Service()
      return n as Integer
    end @serviceInt

    @serviceText = () -->
      t Text = Service()
      return t as Text
    end @serviceText
  `;
  const remotes = [
    { path: '/services/counter', service: {
      public: {
        get: [{ re: [{ count: 'Integer' }], writes: false }],
        $as: [{ re: ['Integer'], writes: false }],
      },
    } },
    { path: '/services/store', service: {
      public: {
        'ping.': [{ writes: true }],
        $as: [{ re: ['Integer'], writes: false }, { re: ['Text'], writes: false }],
      },
    } },
    { path: './service', params: '()', service: {
      public: {
        'ping.': [{ writes: true }],
        $as: [{ re: ['Integer'], writes: false }, { re: ['Text'], writes: false }],
      },
    } },
  ];

  it('service ref — sends [Integer, as] and replies with the value', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '99', op: 'counterInt', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: { $as: 'Integer' }, ty: 'Type', to: '/services/counter' }) },
      { input: { id: '1', re: 42, 'ty': 'Integer' } },
      { output: { id: '99', re: 42, 'ty': 'Integer', to: 'caller' } },
    );
  });

  it('service ref with several as types — sends the bound type', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '99', op: 'storeInt', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $as: 'Integer' }, ty: 'Type', to: '/services/store' }) },
    );
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '99', op: 'storeText', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $as: 'Text' }, ty: 'Type', to: '/services/store' }) },
    );
  });

  it('class ref, one step — new, then [Integer, as]', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '99', op: 'serviceInt', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: '$new', to: './service' }) },
      { input: { id: '1', re: '#<./service:1>', 'ty': './service', fr: './service' } },
      { output: expect.objectContaining({ id: '2', op: { $as: 'Integer' }, ty: 'Type', to: './service:1' }) },
      { input: { id: '2', re: 42, 'ty': 'Integer' } },
      { output: { id: '99', re: 42, 'ty': 'Integer', to: 'caller' } },
    );
  });

  it('class ref, one step — new, then [Text, as]', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '99', op: 'serviceText', fr: 'caller' } },
      { output: expect.objectContaining({ id: '1', op: '$new', to: './service' }) },
      { input: { id: '1', re: '#<./service:1>', 'ty': './service', fr: './service' } },
      { output: expect.objectContaining({ id: '2', op: { $as: 'Text' }, ty: 'Type', to: './service:1' }) },
      { input: { id: '2', re: 'hello', 'ty': 'Text' } },
      { output: { id: '99', re: 'hello', 'ty': 'Text', to: 'caller' } },
    );
  });
});

describe('type coercion — class ref constructed at the top level', () => {
  it('declared in the header', async () => {
    const actor = await createActor(`
      use Service = "./service" as () -> *{
        ping. () => .
      } | Integer

      s = Service()

      @asInt = () -->
        n Integer = s
        return n as Integer
      end @asInt
    `, { expects: [{ output: expect.objectContaining({ op: '$new', to: './service' }) }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: '#<./service:1>', 'ty': './service', fr: './service' } },
      { input: { id: '99', op: 'asInt', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $as: 'Integer' }, ty: 'Type', to: './service:1' }) },
      { input: { id: '2', re: 42, 'ty': 'Integer' } },
      { output: { id: '99', re: 42, 'ty': 'Integer', to: 'caller' } },
    );
  });

  it('document supplied through options.remotes', async () => {
    const actor = await createActor(`
      use Service = "./service"

      s = Service()

      @asInt = () -->
        n Integer = s
        return n as Integer
      end @asInt
    `, {
      compileOptions: { remotes: [{ path: './service', params: '()', service: { public: { 'ping.': [{ writes: true }], $as: [{ re: ['Integer'], writes: false }] } } }] },
      expects: [{ output: expect.objectContaining({ op: '$new', to: './service' }) }],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: '#<./service:1>', 'ty': './service', fr: './service' } },
      { input: { id: '99', op: 'asInt', fr: 'caller' } },
      { output: expect.objectContaining({ op: { $as: 'Integer' }, ty: 'Type', to: './service:1' }) },
      { input: { id: '2', re: 42, 'ty': 'Integer' } },
      { output: { id: '99', re: 42, 'ty': 'Integer', to: 'caller' } },
    );
  });
});

describe('type coercion — compile errors when the document lacks the as type', () => {
  it('service ref, declared in the header', () => {
    expect(() => compileSource(`
      use Counter = "/services/counter" as {
        get () -> (count: Integer)
      }
      @readInt = () -->
        n Integer = Counter
        return n as Integer
      end @readInt
    `)).toThrow();
  });

  it('class ref, declared in the header', () => {
    expect(() => compileSource(`
      use Service = "./service" as () -> *{
        ping. () => .
      }
      @asInt = () -->
        n Integer = Service()
        return n as Integer
      end @asInt
    `)).toThrow();
  });

  it('service ref, through options.remotes', () => {
    expect(() => compileSource(`
      use Counter = "/services/counter"
      @readInt = () -->
        n Integer = Counter
        return n as Integer
      end @readInt
    `, { remotes: [{ path: '/services/counter', service: { public: { get: [{ re: [{ count: 'Integer' }], writes: false }] } } }] })).toThrow();
  });

  it('class ref, through options.remotes', () => {
    expect(() => compileSource(`
      use Service = "./service"
      @asInt = () -->
        n Integer = Service()
        return n as Integer
      end @asInt
    `, { remotes: [{ path: './service', params: '()', service: { public: { 'ping.': [{ writes: true }] } } }] })).toThrow();
  });
});

// ── `as` renders or fails ───────────────────────────────────────────────────
// A failed `as` ends the enclosing call with an `ex` naming both types, and no
// later code sees the value.

describe('as — provably wrong is a compile error', () => {
  it('"x" as Integer', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      @go = {
      return "x" as Integer
      }
    `)).toThrow('Cannot render Text as Integer');
  });

  it('"42" as Integer', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      @go = {
      return "42" as Integer
      }
    `)).toThrow('Cannot render Text as Integer');
  });

  it('42 as Text', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      @go = {
      return 42 as Text
      }
    `)).toThrow('Cannot render Integer as Text');
  });

  it('1.5 as Integer', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      @go = {
      return 1.5 as Integer
      }
    `)).toThrow('Cannot render Decimal as Integer');
  });

  it('null as Integer', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      @go = {
      x = null as Integer
      return r: x
      }
    `)).toThrow('Cannot render null as Integer');
  });

  it('true as Text', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      @go = {
      return true as Text
      }
    `)).toThrow('Cannot render Boolean as Text');
  });

  it('bound first', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      @go = {
      x = "x" as Integer
      return x
      }
    `)).toThrow('Cannot render Text as Integer');
  });

  it('"x" as a Type', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      @go = {
      return "x" as Point
      }
    `)).toThrow('Cannot render Text as Point');
  });

  it('a Type as a scalar it neither presents itself as nor holds first', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      @go = {
        p Point = Point(x: 1, y: 2)
        return p as Text
      }
    `)).toThrow("'p as Text' reads a Point as a Text, and 'Point' presents itself as nothing: its fields are read from its spread, '… = ...p'");
  });

  it('a path as a constructor profile', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      Thing = "./thing" as (a: Integer) -> *{ get () -> (Integer) }
      @go = () -> 1
    `)).toThrow("Cannot render Text as an actor — no such rendering, so this 'as' can only fail");
  });

  it('a number as an interface', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      Thing = 5 as { get () -> (Integer) }
      @go = () -> 1
    `)).toThrow("Cannot render Integer as an actor — no such rendering, so this 'as' can only fail");
  });

  it('a list as an interface', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      Thing = [1] as { get () -> (Integer) }
      @go = () -> 1
    `)).toThrow("Cannot render List[Integer] as an actor — no such rendering, so this 'as' can only fail");
  });

  it('a Type as an interface', () => {
    expect(() => compileSource(`
      term Point(x: Integer, y: Integer)
      Thing = Point(x: 1, y: 2) as { get () -> (Integer) }
      @go = () -> 1
    `)).toThrow("Cannot render Point as an actor — no such rendering, so this 'as' can only fail");
  });
});
