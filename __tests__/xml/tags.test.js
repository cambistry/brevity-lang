import { expectBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// XML class invocation
//
// <T attr="value" attr2={expr} /> is syntax sugar for T(attr: "value", attr2: expr), and
// <@T … /> for @T(…): a tag takes the same names a construction does.
//
// Rules:
//   - Self-closing tags only (open/close form is a future feature)
//   - All attributes are named (no positional args)
//   - String attributes: attr="value" or attr='value' → Text
//   - Expression attributes: attr={expr} → any type
//   - Calling a class with positional params via XML is a compiler error
//   - Calling a non-class (plain function) via XML is a compiler error
// ═══════════════════════════════════════════════════════════════════════════════

// ── Compilation ─────────────────────────────────────────────────────────────

describe('XML tags — compilation', () => {
  it('basic self-closing tag compiles', () => {
    expect(() => compileSource(`
      Greeting = *(msg: Text) -> {
        @get = () -> result: msg
      }
      @test = {
        g = <Greeting msg="hello" />
        :result Text = g.get()
        return :result
      }
    `)).not.toThrow();
  });

  it('expression attribute compiles', () => {
    expect(() => compileSource(`
      Box = *(value: Integer) -> {
        @get = () -> result: value
      }
      @test = {
        b = <Box value={42} />
        :result Integer = b.get()
        return :result
      }
    `)).not.toThrow();
  });

  it('mixed string and expression attributes compile', () => {
    expect(() => compileSource(`
      Card = *(title: Text, count: Integer) -> {
        @get = () -> result: title
      }
      @test = {
        c = <Card title="hello" count={5} />
        :result Text = c.get()
        return :result
      }
    `)).not.toThrow();
  });

  it('single-quoted string attribute compiles', () => {
    expect(() => compileSource(`
      Label = *(text: Text) -> {
        @get = () -> result: text
      }
      @test = {
        l = <Label text='world' />
        :result Text = l.get()
        return :result
      }
    `)).not.toThrow();
  });

  it('class with positional params is a compiler error', () => {
    expect(() => compileSource(`
      Point = *(x Integer, y Integer) -> {
        @get = () -> result: x
      }
      @test = {
        p = <Point x={1} y={2} />
        :result Integer = p.get()
        return :result
      }
    `)).toThrow(/positional/i);
  });

  it('non-class name is a compiler error', () => {
    expect(() => compileSource(`
      fn = (a: Integer) -> { a }
      @test = {
        result Integer = <fn a={5} />
        return :result
      }
    `)).toThrow();
  });

  it('no attributes compiles', () => {
    expect(() => compileSource(`
      Empty = * {
        @ping = () -> result: 1
      }
      @test = {
        e = <Empty />
        :result Integer = e.ping()
        return :result
      }
    `)).not.toThrow();
  });

  it('complex expression in attribute compiles', () => {
    expect(() => compileSource(`
      Box = *(value: Integer) -> {
        @get = () -> result: value
      }
      @test = {
        x Integer = 10
        b = <Box value={x + 5} />
        :result Integer = b.get()
        return :result
      }
    `)).not.toThrow();
  });
});

describe('xml tags — runtime', () => {
  const script = String.raw`
    \ XML tags — runtime
    Greeting = *(msg: Text) -> {
      @get = () -> result: msg
    }

    Box = *(value: Integer) -> {
      @get = () -> result: value
    }

    @Pane = *(title: Text) -> {
      @get = () -> result: title
    }

    Card = *(title: Text, count: Integer) -> {
      @getTitle = () -> result: title
      @getCount = () -> result: count
    }

    @testString = () -->
      g = <Greeting msg="hello" />
      :result Text = g.get()
      return :result
    end @testString

    @testExpr = () -->
      b = <Box value={42} />
      :result Integer = b.get()
      return :result
    end @testExpr

    @testPublic = () -->
      p = <@Pane title="shared" />
      :result Text = p.get()
      return :result
    end @testPublic

    @testMixed = () -->
      c = <Card title="world" count={7} />
      :result Text = c.getTitle()
      return :result
    end @testMixed

    @testMixedCount = () -->
      c = <Card title="world" count={7} />
      :result Integer = c.getCount()
      return :result
    end @testMixedCount

    @testComputedExpr = () -->
      x Integer = 10
      b = <Box value={x * 3} />
      :result Integer = b.get()
      return :result
    end @testComputedExpr

    \ XML tags — no attributes
    Empty = * {
      @ping = () -> result: 1
    }

    @test = () -->
      e = <Empty />
      :result Integer = e.ping()
      return :result
    end @test

    \ XML tags — equivalence with function syntax
    Config = *(host: Text, port: Integer) -> {
      @getHost = () -> result: host
      @getPort = () -> result: port
    }

    @testXml = () -->
      c = <Config host="localhost" port={8080} />
      :result Text = c.getHost()
      return :result
    end @testXml

    @testFn = () -->
      c = Config(host: "localhost", port: 8080)
      :result Text = c.getHost()
      return :result
    end @testFn

    @testXmlPort = () -->
      c = <Config host="localhost" port={8080} />
      :result Integer = c.getPort()
      return :result
    end @testXmlPort

    @testFnPort = () -->
      c = Config(host: "localhost", port: 8080)
      :result Integer = c.getPort()
      return :result
    end @testFnPort

    \ XML tags — optional params
    Widget = *(label: Text = "default", size: Integer = 10) -> {
      @getLabel = () -> result: label
      @getSize = () -> result: size
    }

    @testAllProvided = () -->
      w = <Widget label="custom" size={20} />
      :result Text = w.getLabel()
      return :result
    end @testAllProvided

    @testDefaults = () -->
      w = <Widget />
      :result Text = w.getLabel()
      return :result
    end @testDefaults

    @testPartial = () -->
      w = <Widget label="partial" />
      :result Integer = w.getSize()
      return :result
    end @testPartial
  `;

  // ── Runtime: basic usage ────────────────────────────────────────────────────

  it('XML tags — runtime — string attribute', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testString', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'hello' }], to: 'c' } },
    );
  });

  it('XML tags — runtime — expression attribute', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testExpr', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 42 }], to: 'c' } },
    );
  });

  it('XML tags — runtime — a public class\'s tag', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'testPublic', from: 'c' } },
      { output: { id: '6', 'ty': [{ result: 'Text' }], re: [{ result: 'shared' }], to: 'c' } },
    );
  });

  it('XML tags — runtime — mixed — string attribute', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'testMixed', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Text' }], re: [{ result: 'world' }], to: 'c' } },
    );
  });

  it('XML tags — runtime — mixed — expression attribute', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'testMixedCount', from: 'c' } },
      { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } },
    );
  });

  it('XML tags — runtime — computed expression in attribute', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'testComputedExpr', from: 'c' } },
      { output: { id: '5', 'ty': [{ result: 'Integer' }], re: [{ result: 30 }], to: 'c' } },
    );
  });

  // ── Runtime: no attributes ──────────────────────────────────────────────────

  it('XML tags — no attributes — no-attribute tag constructs correctly', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'test', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } },
    );
  });

  // ── R:untime XML equivalent to function call syntax ─────────────────────────

  it('XML tags — equivalence with function syntax — XML and function call produce same string result', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testXml', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'localhost' }], to: 'c' } },
    );
  });

  it('XML tags — equivalence with function syntax — function call produces same string result', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testFn', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Text' }], re: [{ result: 'localhost' }], to: 'c' } },
    );
  });

  it('XML tags — equivalence with function syntax — XML and function call produce same integer result', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'testXmlPort', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 8080 }], to: 'c' } },
    );
  });

  it('XML tags — equivalence with function syntax — function call produces same integer result', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'testFnPort', from: 'c' } },
      { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 8080 }], to: 'c' } },
    );
  });

  // ── Runtime: optional params with XML ───────────────────────────────────────

  it('XML tags — optional params — all attributes provided', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'testAllProvided', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Text' }], re: [{ result: 'custom' }], to: 'c' } },
    );
  });

  it('XML tags — optional params — no attributes — defaults fill in', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'testDefaults', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Text' }], re: [{ result: 'default' }], to: 'c' } },
    );
  });

  it('XML tags — optional params — partial attributes — remaining use defaults', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'testPartial', from: 'c' } },
      { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 10 }], to: 'c' } },
    );
  });
});
