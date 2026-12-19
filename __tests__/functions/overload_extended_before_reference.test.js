import { expectBehavior, compileSource } from '../helpers.js';

// A clause is added to an overload (`g << …`) only before any reference to it in the scope: a
// clause changes what the function does, and a reference before it would hold another
// (notes/overload-extended-before-reference-2026-12-18.md). At file level and in a body.
describe('an overload extended before it is referenced', () => {
  const script = `
    g = () -> 5
    g << (n Integer) -> n
    h = &g
    @file = (k Integer) -> {
      return h(), g(k)
    }
    @body = (k Integer) -> {
      f = () -> 1
      f << (n Integer) -> n * 2
      return f(), f(k)
    }
  `;

  it('its clauses added first, then called and passed: at file level and in a body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { file: 7 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, 7], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: { body: 7 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [1, 14], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });
});

describe('an overload extended after it is referenced — compile errors', () => {
  it('at file level, after `&g`', () => {
    expect(() => compileSource(`
      g = () -> 5
      h = &g
      g << (n Integer) -> n
      @go = () -> h()
    `)).toThrow("A clause is added to 'g' after it's referenced (line 3): add an overload's clauses before any reference to it");
  });

  it('at file level, after a call of it in a handler', () => {
    expect(() => compileSource(`
      g = () -> 5
      @early = () -> g()
      g << (n Integer) -> n
    `)).toThrow("A clause is added to 'g' after it's referenced (line 3): add an overload's clauses before any reference to it");
  });

  it('in a body, after `&g`', () => {
    expect(() => compileSource(`
      @go = (k Integer) -> {
        g = () -> 5
        h = &g
        g << (n Integer) -> n
        return 1
      }
    `)).toThrow("A clause is added to 'g' after it's referenced (line 4): add an overload's clauses before any reference to it");
  });

  it('in a body, after a call of it', () => {
    expect(() => compileSource(`
      @go = (k Integer) -> {
        g = () -> 5
        r = g()
        g << (n Integer) -> n
        return r
      }
    `)).toThrow("A clause is added to 'g' after it's referenced (line 4): add an overload's clauses before any reference to it");
  });

  it('in a body, after it is passed', () => {
    expect(() => compileSource(`
      run = (f () -> (Integer)) -> f()
      @go = (k Integer) -> {
        g = () -> 5
        r = run(&g)
        g << (n Integer) -> n
        return r
      }
    `)).toThrow("A clause is added to 'g' after it's referenced (line 5): add an overload's clauses before any reference to it");
  });
});
