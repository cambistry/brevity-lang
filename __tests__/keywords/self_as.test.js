import { expectBehavior } from '../helpers.js';

// One script for the class describes: this one and the two-step one.
const classes = `
    One = *() -->
      as Integer = () -> 1
      as Text = () -> "one"
      as Boolean = () -> true
      @ping = () -> pong: "ok" as Text
      @hi = { return 2 }
    end One

    Multi = *() -->
      as Integer = () -> 42
      as Text = () -> "forty-two"
      as Boolean = () -> false
      @ping = () -> pong: "ok" as Text
    end Multi

    Greeter = *() -->
      as Integer = () -> 99
      @hello = () -> answer: "world" as Text
    end Greeter

    Wrapper = *() -->
      as !Wrapper = () -> 0
      @ping = () -> pong: "ok" as Text
    end Wrapper

    WrapperText = *() -->
      as !WrapperText = () -> "default"
      @ping = () -> pong: "ok" as Text
    end WrapperText

    OneTwoLine = *() -->
      as Integer
        =
        () -> 1
      @ping = () -> pong: "ok" as Text
    end OneTwoLine

    Dual = *() -->
      as Integer = () -> 7
      @greet = () -> msg: "hi" as Text
    end Dual

    Ruled = *() -->
      @next = (n Integer) -> n + 1
      as Text = () -> "ruled"
    end Ruled

    @asInt = () -->
      w Integer = One()
      return w as Integer
    end @asInt
    @asText = () -->
      t Text = One()
      return t as Text
    end @asText
    @asBool = () -->
      b Boolean = One()
      return b as Boolean
    end @asBool
    @multiCast = () -->
      n Integer = Multi()
      t Text = Multi()
      b Boolean = Multi()
      return n: n as Integer, t: t as Text, b: b as Boolean
    end @multiCast

    @untypedRef = () -->
      g = *Greeter()
      :answer = g.hello()
      return :answer as Text
    end @untypedRef

    @negatedInt = () -->
      n Integer = Wrapper()
      return n as Integer
    end @negatedInt
    @negatedText = () -->
      t Text = WrapperText()
      return t as Text
    end @negatedText
    @twoLineForm = () -->
      w Integer = OneTwoLine()
      return w as Integer
    end @twoLineForm
    @dualCoexist = () -->
      n Integer = Dual()
      d = *Dual()
      :msg = d.greet()
      return n: n as Integer, msg: msg as Text
    end @dualCoexist
    @ruled = () -->
      r = *Ruled()
      k Integer = r.next(2)
      t Text = Ruled()
      return k: k, t: t
    end @ruled

    C = () -> *{
      as Integer = () -> 42
      as Text = () -> "forty-two"
      @ping = () -> pong: "ok" as Text
    }

    @refInt = () -->
      c = C()
      n Integer = c
      return n as Integer
    end @refInt

    @refText = () -->
      c = C()
      t Text = c
      return t as Text
    end @refText

    mkOne = () -> One()
    @returned = {
      o = mkOne()
      t Text = o
      return t
    }
    @returnedDirect = {
      t Text = mkOne()
      return t
    }
    @returnedInLambda = {
      f = () -> {
        o = mkOne()
        t Text = o
        return t
      }
      return f()
    }
    Holder = () -> *{
      @f = {
        o = mkOne()
        t Text = o
        return t
      }
    }
    holder = Holder()
    @returnedInClass = { return holder.f() }
    @ownType = {
      o = mkOne()
      p One = o
      t Text = p
      return p.hi(), t
    }
    @ownTypeInLambda = {
      f = () -> {
        o = mkOne()
        p One = o
        return p.hi()
      }
      return f()
    }
    @asAnything = {
      o = mkOne()
      p Anything = o
      return 1
    }
    @returnedInMap = {
      return List.map([1], (i Integer) -> {
        o = mkOne()
        t Text = o
        return t
      })
    }
    @returnedInFilter = {
      return List.filter([1, 2], (i Integer) -> {
        o = mkOne()
        t Text = o
        t == "one"
      })
    }
    MapHolder = () -> *{
      @f = {
        return List.map([1], (i Integer) -> {
          o = mkOne()
          t Text = o
          return t
        })
      }
    }
    mapHolder = MapHolder()
    @returnedInClassMap = { return mapHolder.f() }
    @ownTypeInMap = {
      return List.map([1], (i Integer) -> {
        o = mkOne()
        p One = o
        t Text = p
        return t
      })
    }
    rd = () : Text -> mkOne()
    rn = () : (t: Text) -> (t: mkOne())
    @valueTyped = { return rd() }
    ri = (b Boolean) : Text -> if (b) mkOne() else "x"
    Maker = () -> *{ @make = { return One() } }
    rm = () : Text -> {
      k = Maker()
      return k.make()
    }
    @viaIf = (b Boolean) -> ri(b)
    @viaInstance = { return rm() }
    @valueNamed = { return ...rn() }
    @valueInMap = { return List.map([1], (i Integer) : Text -> mkOne()) }
`;

describe('as clauses', () => {
  const script = classes;

  it('as Integer — literal cast', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'asInt', fr: 'c' } }, { output: { id: '1', 'ty': 'Integer', re: 1, to: 'c' } });
  });

  it('as Text — literal cast', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'asText', fr: 'c' } }, { output: { id: '2', 'ty': 'Text', re: 'one', to: 'c' } });
  });

  it('as Boolean — literal cast', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'asBool', fr: 'c' } }, { output: { id: '3', 'ty': 'Boolean', re: true, to: 'c' } });
  });

  it('multiple as clauses — correct one selected by target type', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'multiCast', fr: 'c' } },
      { output: { id: '4', 'ty': { n: 'Integer', t: 'Text', b: 'Boolean' }, re: { n: 42, t: 'forty-two', b: false }, to: 'c' } },
    );
  });

  it('untyped assignment — no cast, still works via ref', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'untypedRef', fr: 'c' } }, { output: { id: '5', 'ty': { answer: 'Text' }, re: { answer: 'world' }, to: 'c' } });
  });

  it('negated catch-all — as !Self (Integer target)', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'negatedInt', fr: 'c' } }, { output: { id: '6', 'ty': 'Integer', re: 0, to: 'c' } });
  });

  it('negated catch-all — as !Self (Text target)', async () => {
    await expectBehavior(script, { input: { id: '7', op: 'negatedText', fr: 'c' } }, { output: { id: '7', 'ty': 'Text', re: 'default', to: 'c' } });
  });

  it('as clause — two-line form', async () => {
    await expectBehavior(script, { input: { id: '8', op: 'twoLineForm', fr: 'c' } }, { output: { id: '8', 'ty': 'Integer', re: 1, to: 'c' } });
  });

  it('a clause right after a function entry', async () => {
    await expectBehavior(script,
      { input: { id: '10', op: 'ruled', fr: 'c' } },
      { output: { id: '10', 'ty': { k: 'Integer', t: 'Text' }, re: { k: 3, t: 'ruled' }, to: 'c' } },
    );
  });

  it('an instance a function returns, bound typed: in a handler, a lambda and a class\'s function; the call bound itself', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'returned', fr: 'c' } },
      { output: { id: '1', re: 'one', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'returnedInLambda', fr: 'c' } },
      { output: { id: '2', re: 'one', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'returnedInClass', fr: 'c' } },
      { output: { id: '3', re: 'one', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: 'returnedDirect', fr: 'c' } },
      { output: { id: '4', re: 'one', ty: 'Text', to: 'c' } },
      { input: { id: '5', op: 'returnedInMap', fr: 'c' } },
      { output: { id: '5', re: 'one', ty: ['=t', 'List', 'Text'], to: 'c' } },
      { input: { id: '6', op: 'ownTypeInMap', fr: 'c' } },
      { output: { id: '6', re: 'one', ty: ['=t', 'List', 'Text'], to: 'c' } },
      { input: { id: '7', op: 'returnedInFilter', fr: 'c' } },
      { output: { id: '7', re: [1, 2], ty: ['=t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '8', op: 'returnedInClassMap', fr: 'c' } },
      { output: { id: '8', re: 'one', ty: ['=t', 'List', 'Text'], to: 'c' } },
    );
  });

  it("a function's value that is an instance, typed Text: one expression, a named slot, a List's lambda", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'valueTyped', fr: 'c' } },
      { output: { id: '1', re: 'one', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'valueNamed', fr: 'c' } },
      { output: { id: '2', re: { t: 'one' }, ty: { t: 'Text' }, to: 'c' } },
      { input: { id: '3', op: 'valueInMap', fr: 'c' } },
      { output: { id: '3', re: 'one', ty: ['=t', 'List', 'Text'], to: 'c' } },
    );
  });

  it("a declared reply over an if's branches, or an instance's call, that may be an instance: asked", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaIf: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 'one', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { viaIf: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'viaInstance', fr: 'c' } },
      { output: { id: '3', re: 'one', ty: 'Text', to: 'c' } },
    );
  });

  it('an instance a function returns, bound to its own class or to Anything, is the instance, not asked', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ownType', fr: 'c' } },
      { output: { id: '1', re: [2, 'one'], ty: ['Integer', 'Text'], to: 'c' } },
      { input: { id: '2', op: 'ownTypeInLambda', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'asAnything', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('actor with both as clauses and public functions coexist', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: 'dualCoexist', fr: 'c' } },
      { output: { id: '9', 'ty': { n: 'Integer', msg: 'Text' }, re: { n: 7, msg: 'hi' }, to: 'c' } },
    );
  });
});

// ── Wire message protocol: { $as: Type }, tagged Type ─────────────────────

// One script for both file-level describes with typed clauses.
const fileLevel = `
    as Integer = () -> 42
    as Text = () -> "forty-two"
    as Boolean = () -> false
    as Integer | Decimal = () -> 7
    @ping = () -> pong: "ok" as Text
`;

describe('as — CAM message (file-level actor)', () => {
  const script = fileLevel;

  it('as Integer — file-level actor responds to { $as: Integer } op', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { $as: 'Integer' }, ty: 'Type', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 42, to: 'c' } },
    );
  });

  it('the type out of its arg list is refused, and an untagged one too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: ['Integer', '$as'], ty: 'Type', fr: 'c' } },
      { output: { id: '1', ex: { $as: 'bad_op' }, to: 'c' } },
      { input: { id: '2', op: { $as: 'Integer' }, fr: 'c' } },
      { output: { id: '2', ex: { $as: 'schema_required' }, to: 'c' } },
    );
  });

  it('public handler still works alongside as clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'ping', fr: 'c' } },
      { output: { id: '2', 'ty': { pong: 'Text' }, re: { pong: 'ok' }, to: 'c' } },
    );
  });
});

describe('as — CAM message (file-level, multiple clauses)', () => {
  const script = fileLevel;

  it('as a union: tagged as its value is', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { $as: 'Integer | Decimal' }, ty: 'Type', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 7, to: 'c' } },
    );
  });

  it('as Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { $as: 'Integer' }, ty: 'Type', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 42, to: 'c' } },
    );
  });

  it('as Text', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { $as: 'Text' }, ty: 'Type', fr: 'c' } },
      { output: { id: '2', 'ty': 'Text', re: 'forty-two', to: 'c' } },
    );
  });

  it('as Boolean', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { $as: 'Boolean' }, ty: 'Type', fr: 'c' } },
      { output: { id: '3', 'ty': 'Boolean', re: false, to: 'c' } },
    );
  });
});

describe('as — CAM message (file-level, negated catch-all)', () => {
  const script = `
    as !class = () -> 0
    @ping = () -> pong: "ok" as Text
  `;

  it('negated catch-all responds to any type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { $as: 'Integer' }, ty: 'Type', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 0, to: 'c' } },
    );
  });

  it('negated catch-all responds to Text', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { $as: 'Text' }, ty: 'Type', fr: 'c' } },
      { output: { id: '2', 'ty': 'Text', re: 0, to: 'c' } },
    );
  });
});

describe('as — CAM message (two-step: ref then typed assign)', () => {
  const script = classes;

  it('typed assign from ref sends { $as: Integer } message', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'refInt', fr: 'c' } },
      { output: { id: '1', 'ty': 'Integer', re: 42, to: 'c' } },
    );
  });

  it('typed assign from ref sends { $as: Text } message', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'refText', fr: 'c' } },
      { output: { id: '2', 'ty': 'Text', re: 'forty-two', to: 'c' } },
    );
  });
});

