import { compileSource, expectBehavior } from '../helpers.js';
import { tokenize } from '../../src/lexer.js';
import { parse } from '../../src/parser.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A type name in scope is reserved, so a lone name after a destructure key's
// colon (`key: X = f()`) is the type X when one is in scope, and otherwise the
// local the field binds to. Capitalization plays no part.
// ═══════════════════════════════════════════════════════════════════════════════

describe('destructure — key: X resolves by scope', () => {
  it('a name with no type in scope is the local', () => {
    expect(parse(tokenize(`
      f = (n Integer) -> { return value: n }
      @go = { value: v = f(7); return result: v }
    `)).actors[0].functions.find(fn => fn.name === '@go').body.find(s => s.type === 'DestructureAssign').pattern)
      .toEqual([{ key: 'value', name: 'v', type: null }]);
  });

  it('a type in scope is the field type', () => {
    expect(parse(tokenize(`
      f = (n Integer) -> { return value: n }
      @go = { value: Integer = f(7); return :value }
    `)).actors[0].functions.find(fn => fn.name === '@go').body.find(s => s.type === 'DestructureAssign').pattern)
      .toEqual([{ named: true, name: 'value', typeEnc: 'Integer' }]);
  });

  it('a capitalized name with no type in scope is a local', () => {
    expect(parse(tokenize(`
      f = (n Integer) -> { return value: n }
      @go = { value: Total = f(7); return result: Total }
    `)).actors[0].functions.find(fn => fn.name === '@go').body.find(s => s.type === 'DestructureAssign').pattern)
      .toEqual([{ key: 'value', name: 'Total', type: null }]);
  });

  it('a lowercase type in scope is the field type', () => {
    expect(parse(tokenize(`
      type pt(Integer)
      g = (n Integer) -> { return value: pt(n) }
      @go = { value: pt = g(7); return :value }
    `)).actors[0].functions.find(fn => fn.name === '@go').body.find(s => s.type === 'DestructureAssign').pattern)
      .toEqual([{ named: true, name: 'value', typeEnc: ':pt' }]);
  });

  it('a class declared later in the file is in scope', () => {
    expect(parse(tokenize(`
      g = (n Integer) -> { return value: Box(n) }
      @go = { value: Box = g(7); return :value }
      Box = *(v Integer) -> { @get = () -> r: v }
    `)).actors[0].functions.find(fn => fn.name === '@go').body.find(s => s.type === 'DestructureAssign').pattern)
      .toEqual([{ named: true, name: 'value', typeEnc: ':~Box' }]);
  });

  it('a local may not take the name of a type in scope', () => {
    expect(() => compileSource(`
      type Pt(Integer)
      f = (n Integer) -> { return value: n }
      @go = { value: Pt Integer = f(7); return result: Pt }
    `))
      .toThrow(/type name is reserved/);
  });

  it('key: v binds the local at runtime', async () => {
    await expectBehavior(`
      f = (n Integer) -> { return value: n }
      @go = { value: v Integer = f(7); return result: v }
    `,
      { input: { id: '1', op: 'go', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } },
    );
  });
});

describe('public constant — @x = Name(…) needs a type in scope', () => {
  it('a lowercase type constructs a constant', () => {
    expect(() => compileSource(`
      type pt(Integer)
      @origin = pt(0)
    `)).not.toThrow();
  });

  it('a function call is not a constant', () => {
    expect(() => compileSource(`
      f = (n Integer) -> { n + 1 }
      @x = f(1)
    `))
      .toThrow(/'@x' is public — only functions can be public/);
  });
});
