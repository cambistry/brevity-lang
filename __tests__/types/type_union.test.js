import { expectBehavior, compileSource } from '../helpers.js';
import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Compile checks — Type | null valid syntax
// ═══════════════════════════════════════════════════════════════════════════════

describe('Type | null — valid syntax', () => {
  it('Integer | null is valid', () => {
    expect(() => compileSource(`@test = { x Integer | null = null; return result: 0 }\n`)).not.toThrow();
  });

  it('Text | null is valid', () => {
    expect(() => compileSource(`@test = { x Text | null = null; return result: 0 }\n`)).not.toThrow();
  });

  it('Float | null is valid', () => {
    expect(() => compileSource(`@test = { x Float | null = null; return result: 0 }\n`)).not.toThrow();
  });

  it('Boolean | null is valid', () => {
    expect(() => compileSource(`@test = { x Boolean | null = null; return result: 0 }\n`)).not.toThrow();
  });

  it('List[Integer] | null is valid', () => {
    expect(() => compileSource(`@test = { x List[Integer] | null = null; return result: 0 }\n`)).not.toThrow();
  });

  it('List[Text] | null is valid', () => {
    expect(() => compileSource(`@test = { x List[Text] | null = null; return result: 0 }\n`)).not.toThrow();
  });
});

describe('Type | null — a plural is not a type', () => {
  it('Integers | null throws', () => {
    expect(() => compileSource(`@test = { x Integers | null = null; return result: 0 }\n`))
      .toThrow();
  });

  it('Texts | null throws', () => {
    expect(() => compileSource(`@test = { x Texts | null = null; return result: 0 }\n`))
      .toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Type | null runtime behaviour
// ═══════════════════════════════════════════════════════════════════════════════

describe('Type | null — runtime behaviour', () => {
  const script = `
      @textNonNull = () -->
        msg Text | null = "hello"
        return result: msg
      end @textNonNull

      @floatNull = () -->
        x Float | null = null
        return result: x
      end @floatNull

      last *Text? = null
      @keep! = (t Text?) -> { last <- t }

      @branch = (d Text | null, n Integer) -> {
        b Text = if d == null { "n" } else { d ?? "x" }
        c Text = if n > 0 { b + "!" } else { b }
        m Integer = if n > 0 { n % 3 } else { 0 }
        return (b, c, m)
      }
  `;

  it('Text | null var holding a Text value replies correctly', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'textNonNull', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } },
    );
  });

  it('Float | null var holding null replies correctly', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'floatNull', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'null' }, re: { result: null }, to: 'c' } },
    );
  });

  it('a Text? cell and param take a Text and null', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~last' }, fr: 't' } },
      { output: { id: '1', ty: 'null', re: null, to: 't' } },
      { input: { id: 'k1', op: [['hi'], 'keep!'], ty: 'Text', fr: 'c' } },
      { output: { id: 'k1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~last' }, fr: 't' } },
      { output: { id: '2', ty: 'Text', re: 'hi', to: 't' } },
      { input: { id: 'k2', op: [[null], 'keep!'], ty: 'null', fr: 'c' } },
      { output: { id: 'k2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', test: { get: '~last' }, fr: 't' } },
      { output: { id: '3', ty: 'null', re: null, to: 't' } },
    );
  });

  // An operator in an \`if\` used as a value: \`??\`, a Text \`+\` and \`%\` as anywhere else.
  it('?? in a branch of an if used as a value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['d', 4], 'branch'], ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: ['d', 'd!', 1], ty: ['Text', 'Text', 'Integer'], to: 'c' } },
      { input: { id: '2', op: [[null, 0], 'branch'], ty: ['null', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: ['n', 'n', 0], ty: ['Text', 'Text', 'Integer'], to: 'c' } },
    );
  });
});

// \`T?\` is \`T | null\`, wherever a type is written; \`?\` binds to the type, tighter than \`*\`.
describe('T? — the same type as T | null', () => {
  it('in a cell, a list, a union and a type argument', () => {
    expect(extract('c *Text? = null\n').ast.actors[0].stateVarDecls[0].typeNameEnc).toEqual(extract('c *Text | null = null\n').ast.actors[0].stateVarDecls[0].typeNameEnc);
    expect(extract('c *List[Text]? = null\n').ast.actors[0].stateVarDecls[0].typeNameEnc).toEqual(extract('c *List[Text] | null = null\n').ast.actors[0].stateVarDecls[0].typeNameEnc);
    expect(extract('c *List[Text?] = []\n').ast.actors[0].stateVarDecls[0].typeNameEnc).toEqual(extract('c *List[Text | null] = []\n').ast.actors[0].stateVarDecls[0].typeNameEnc);
    expect(extract('c *Text? | Integer = 1\n').ast.actors[0].stateVarDecls[0].typeNameEnc).toEqual(extract('c *Text | null | Integer = 1\n').ast.actors[0].stateVarDecls[0].typeNameEnc);
  });

  it('in a positional and a named param, as the interface says: optional, its default null', () => {
    const { interface: iface } = compileSource('@f = (t Text?, n: Integer?) -> 1\n');
    expect(iface.service.public.f[0].args).toEqual([['%opt', ['%or', 'Text', null]], { n: ['%opt', ['%or', 'Integer', null]] }]);
  });

  it('in a local and an optional field', () => {
    expect(() => compileSource(`
      term U(id: Text, nick: Text?)
      @f = {
        x Text? = null
        return 1
      }
    `)).not.toThrow();
  });

  it('a `?` after a type argument is the type\'s only when it follows the bracket', () => {
    expect(() => compileSource('c *List[Text] ? = null\n')).toThrow();
  });

  it('`as T??` reads as a nullable type and a stray `?`', () => {
    expect(() => compileSource(`
      @f = (y Text) -> {
        x Text? = null as Text?? y
        return 1
      }
    `)).toThrow("Expected a line break or ';' after a statement, got QUESTION (line 3)");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// General unions — multi-member, non-null
// ═══════════════════════════════════════════════════════════════════════════════

describe('General unions — valid syntax', () => {
  it('Integer | Text in actor field', () => {
    expect(() => compileSource(`@test = { x Integer | Text = 1; return result: 0 }\n`)).not.toThrow();
  });

  it('Integer | Text | Boolean in actor field', () => {
    expect(() => compileSource(`@test = { x Integer | Text | Boolean = true; return result: 0 }\n`)).not.toThrow();
  });

  it('Integer | Text | null in actor field', () => {
    expect(() => compileSource(`@test = { x Integer | Text | null = null; return result: 0 }\n`)).not.toThrow();
  });

  it('List[Integer] | Text in actor field', () => {
    expect(() => compileSource(`@test = { xs List[Integer] | Text = "hi"; return result: 0 }\n`)).not.toThrow();
  });

  it('Integer | Text in a param, one per line', () => {
    expect(() => compileSource(`
      @id = (
        x Integer | Text
      ) -->
        return result: x
      end @id
    `)).not.toThrow();
  });

  it('Integer | Text in return as-clause', () => {
    expect(() => compileSource(`
      @pick = (
        flag Boolean
      ) -->
        return 1 as Integer | Text
      end @pick
    `)).not.toThrow();
  });

  it('a plural in a multi-member union', () => {
    expect(() => compileSource(`@test = { x Integers | Text = 1; return result: 0 }\n`))
      .toThrow();
  });
});

// After a `|`, any type a name may hold: a function type, as before it. A tuple shape types no
// name, alone or in a union (notes/a-tuple-shape-types-only-a-function-2026-12-16.md).
describe('General unions — a member after the bar is any type', () => {
  it('a tuple, in a param: refused', () => {
    expect(() => compileSource(`@f = (x Integer | (Integer, Integer)) -> 1\n`)).toThrow("a name isn't typed by a tuple shape");
  });

  it('a structure, in a cell: refused', () => {
    expect(() => compileSource(`c *Integer | (a: Integer, b: Text) = 1\n@get = () -> 1\n`)).toThrow("a name isn't typed by a tuple shape");
  });

  it('a function type, in a cell', () => {
    expect(() => compileSource(`f *Integer | (Integer) -> (Integer) = 1\n@get = () -> 1\n`)).not.toThrow();
  });

  it('a tuple, in a local: refused', () => {
    expect(() => compileSource(`@test = { x Integer | (Integer, Integer) = 1; return result: 0 }\n`)).toThrow("a name isn't typed by a tuple shape");
  });

  it('a tuple, in a header\'s return type, either side of the bar', () => {
    expect(() => compileSource(`
      @f = (n Integer) : Integer | (Integer, Integer) -> {
        if (n > 0) { return 1 }
        return (1, 2)
      }
    `)).not.toThrow();
    expect(() => compileSource(`
      @f = (n Integer) : (Integer, Integer) | Integer -> {
        if (n > 0) { return 1 }
        return (1, 2)
      }
    `)).not.toThrow();
  });
});

describe('General unions — call-site assignability', () => {
  it('Integer literal is assignable to Integer | Text', () => {
    expect(() => compileSource(`
      take = (x Integer | Text) -> result: x as Integer | Text
      @test = () -->
        :result = take(42)
        return :result
      end @test
    `)).not.toThrow();
  });

  it('Text literal is assignable to Integer | Text', () => {
    expect(() => compileSource(`
      take = (x Integer | Text) -> result: x as Integer | Text
      @test = () -->
        :result = take("hi")
        return :result
      end @test
    `)).not.toThrow();
  });

  it('Boolean literal is rejected by Integer | Text', () => {
    expect(() => compileSource(`
      take = (x Integer | Text) -> result: x as Integer | Text
      @test = () -->
        :result = take(true)
        return :result
      end @test
    `))
      .toThrow(/'Boolean' is not assignable to 'Integer \| Text'/);
  });
});

describe('General unions — runtime behaviour', () => {
  const script = `
      @intSlot = () -->
        x Integer | Text = 42
        return result: x
      end @intSlot

      @textSlot = () -->
        x Integer | Text = "hi"
        return result: x
      end @textSlot

      @echo = (
        x Integer | Text
      ) -->
        return result: x
      end @echo
  `;

  it('Integer | Text slot holding an Integer replies correctly', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'intSlot', fr: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 42 }, to: 'c' } },
    );
  });

  it('Integer | Text slot holding a Text replies correctly', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'textSlot', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hi' }, to: 'c' } },
    );
  });

  it('Integer | Text public param accepts an Integer', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: [[99], 'echo'], 'ty': 'Integer', fr: 'c' } },
      { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 99 }, to: 'c' } },
    );
  });

  it('Integer | Text public param accepts a Text', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: [['hi'], 'echo'], 'ty': 'Text', fr: 'c' } },
      { output: { id: '4', 'ty': { result: 'Text' }, re: { result: 'hi' }, to: 'c' } },
    );
  });
});

describe('Unions — ty is the type of the value sent', () => {
  const script = `
      term Point(Integer, Integer)

      @point = () -->
        p Point | null = Point(1, 2)
        return result: p
      end @point

      @none = () -->
        p Point | null = null
        return result: p
      end @none

      @items = () -->
        xs List[Integer] | null = [1, 2]
        return result: xs
      end @items
  `;

  it('a Point in a Point | null slot is tagged Point', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'point', fr: 'c' } },
      { output: { id: '1', 'ty': { result: ':Point' }, re: { result: [1, 2] }, to: 'c' } },
    );
  });

  it('null in a Point | null slot is tagged null', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'none', fr: 'c' } },
      { output: { id: '2', 'ty': { result: 'null' }, re: { result: null }, to: 'c' } },
    );
  });

  it('a list in a List[Integer] | null slot is tagged List[Integer]', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'items', fr: 'c' } },
      { output: { id: '3', 'ty': { result: ['%t', 'List', ['Integer', 'Integer']] }, re: { result: [1, 2] }, to: 'c' } },
    );
  });
});
