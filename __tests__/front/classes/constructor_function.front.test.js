import { compileTree } from '../helpers.js';

describe('a constructor is a function returning an actor — compile errors', () => {
  it('a singleton is an actor, not a function', () => {
    expect(() => compileTree(`
      S = *{ @get = { 7 } }
      @go = { S().get() }
    `)).toThrow("'S' is an actor, made where it's bound: it isn't a function, so it isn't called");
  });

  it('an arrow with no params before it', () => {
    expect(() => compileTree(`
      C = -> *{ @get = { 7 } }
      @go = { C().get() }
    `)).toThrow();
  });

  it('the star leading the params', () => {
    expect(() => compileTree(`
      C = *(n Integer) -> { @get = { n } }
      @go = { C(1).get() }
    `)).toThrow();
  });
});
