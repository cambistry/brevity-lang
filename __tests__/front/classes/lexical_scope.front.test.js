import { compileTree } from '../helpers.js';

// Code that isn't lexically inside a scope doesn't reach its names, and says so; a
// name bound in a scope isn't bound again inside it. Each error names its boundary.
// The trailing constructor's cases, one per member kind, are in class_scope.test.js
// ('class scope — closure: the trailing constructor skips the class block'), the
// `.`/`::` sigil cases in the same file ('class scope — sigils after a dot'), and a
// block re-binding its own scope's local in if.test.js, repeat_while.test.js and
// function.test.js.
describe('boundaries', () => {
  it('a trailing constructor doesn\'t close over its class block', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{
        @get = { return count }
      } ^ {
        count *Integer = 0
      }
    `)).toThrow("'count' is a member of the class 'C', and a trailing constructor doesn't close over its class block");
  });

  it('…nor does a subclass using its parent\'s class block', () => {
    expect(() => compileTree(`
      C = actor {
        count *Integer = 0
        new = (seed Integer) -> *{ @x = () -> 1 }
      }
      D = C ^ (n Integer) -> *{
        super(n)
        @get = { return count }
      }
    `)).toThrow("'count' is a member of the class 'C', and a subclass of 'C' doesn't close over its class block");
  });

  it('a subclass doesn\'t reach its parent\'s private names', () => {
    expect(() => compileTree(`
      A = () -> *{
        #secret = () -> 5
        @x = () -> 1
      }
      B = A ^ *{
        @get = { return #secret() }
      }
    `)).toThrow("Subclass 'B' cannot access private function '#secret' from superclass");
  });

  it('a file\'s `use` name isn\'t bound again in the file', () => {
    expect(() => compileTree(`
      use Svc = "./svc" as { n () -> (Integer) }
      Svc = 3
    `)).toThrow("'Svc' is bound by 'use' in this file, so it can't be bound or assigned again here");
  });

  it('…nor inside it', () => {
    expect(() => compileTree(`
      use Svc = "./svc" as { n () -> (Integer) }
      @go = {
        Svc = 3
        return 1
      }
    `)).toThrow("Cannot re-bind 'Svc' inside a function — it's bound in the enclosing scope, so use a new name");
  });

  it('an inner `use` name isn\'t bound again in its scope', () => {
    expect(() => compileTree(`
      @go = {
        use DB = "/db" as { n () -> (Integer) }
        DB = 3
        return 1
      }
    `)).toThrow("'DB' is bound by 'use DB = \"/db\" as { n () -> (Integer) }' in this scope, so it can't be bound or assigned again here");
  });

  it('a handler doesn\'t bind a name of its file', () => {
    expect(() => compileTree(`
      k Integer = 5
      @h = {
        k = 2
        return k
      }
    `)).toThrow("Cannot re-bind 'k' inside a function — it's bound in the enclosing scope, so use a new name");
  });
});
