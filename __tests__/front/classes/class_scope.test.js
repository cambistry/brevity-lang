import { compileTree } from '../helpers.js';

describe('class scope — a public cell written through the class, and every actor sees it', () => {
  it('from the constructor block, without the `!`, is an error', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{
        C.pub <- seed
      } ^ { @pub *Integer = 0 }
      @go = () -> 1
    `)).toThrow(/Class 'C' writes \(@pub <- …\) while constructing, so it must be named 'C!'/);
  });
});

describe('class scope — closure: the trailing constructor skips the class block', () => {
  it('a bare public cell, from a method', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = { return @pub } } ^ { @pub *Integer = 1 }
      @go = () -> 1
    `)).toThrow(/'@pub' is a member of the class 'C', and a trailing constructor doesn't close over its class block: reach it as 'C\.pub'/);
  });

  it('a bare protected cell, from a method', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = { return prot } } ^ { prot *Integer = 1 }
      @go = () -> 1
    `)).toThrow(/^'prot' is a member of the class 'C', and a trailing constructor doesn't close over its class block$/);
  });

  it('a bare public function', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = {
        x Integer = @pubFn()
        return x
      } } ^ { @pubFn = () -> 10 }
      @go = () -> 1
    `)).toThrow(/'@pubFn' is a member of the class 'C', and a trailing constructor doesn't close over its class block: reach it as 'C\.pubFn'/);
  });

  it('a bare protected function', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = {
        x Integer = protFn()
        return x
      } } ^ { protFn = () -> 20 }
      @go = () -> 1
    `)).toThrow(/^'protFn' is a member of the class 'C', and a trailing constructor doesn't close over its class block$/);
  });

  it('a bare private function', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = {
        x Integer = #priv()
        return x
      } } ^ { #priv = () -> 3 }
      @go = () -> 1
    `)).toThrow(/'#priv' is private to the class block of 'C', and a trailing constructor doesn't close over it/);
  });

  it('a bare write, from a method', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @w! = { prot <- 2 } } ^ { prot *Integer = 1 }
      @go = () -> 1
    `)).toThrow(/^'prot' is a member of the class 'C', and a trailing constructor doesn't close over its class block$/);
  });

  it('a bare name in a closure in a method', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = {
        f = () -> prot
        x Integer = f()
        return x
      } } ^ { prot *Integer = 1 }
      @go = () -> 1
    `)).toThrow(/^'prot' is a member of the class 'C', and a trailing constructor doesn't close over its class block$/);
  });

  it('a bare read in the constructor block', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{
        n Integer = prot + seed
      } ^ { prot *Integer = 1 }
      @go = () -> 1
    `)).toThrow(/^'prot' is a member of the class 'C', and a trailing constructor doesn't close over its class block$/);
  });

  it('a bare write of a protected cell in the constructor block', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{
        prot <- seed
      } ^ { prot *Integer = 1 }
      @go = () -> 1
    `)).toThrow(/^'prot' is a member of the class 'C', and a trailing constructor doesn't close over its class block$/);
  });

  it('a bare write of a public cell in the constructor block', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{
        @pub <- seed
      } ^ { @pub *Integer = 1 }
      @go = () -> 1
    `)).toThrow(/'@pub' is a member of the class 'C', and a trailing constructor doesn't close over its class block: reach it as 'C\.pub'/);
  });

  it('a write in the constructor block to a name nobody declares is still the usual error', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{
        nope <- seed
      }
      @go = () -> 1
    `)).toThrow(/Cannot set 'nope' — only '\*Type' variables support '<-'/);
  });
});

describe('class scope — only public members after a dot', () => {
  it('a protected cell', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = { return C.prot } } ^ { prot *Integer = 1 }
    `)).toThrow(/^No public member 'prot' in 'C'$/);
  });

  it('a protected cell, nested', () => {
    expect(() => compileTree(`
      C = actor {
        prot *Integer = 1
        new = (seed Integer) -> *{ @r = { return C.prot } }
      }
    `)).toThrow(/^No public member 'prot' in 'C'$/);
  });

  it('a write to a protected cell', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @w! = { C.prot <- 1 } } ^ { prot *Integer = 1 }
    `)).toThrow(/^No public member 'prot' in 'C'$/);
  });

  it('a protected function', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = {
        x Integer = C.protFn()
        return x
      } } ^ { protFn = () -> 20 }
    `)).toThrow(/^No public member 'protFn' in 'C'$/);
  });

  it('a private function, named without its sigil', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = {
        x Integer = C.priv()
        return x
      } } ^ { #priv = () -> 3 }
    `)).toThrow(/^No public member 'priv' in 'C'$/);
  });

  it('a member the class doesn\'t declare', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = { return C.nope } } ^ { @pub *Integer = 1 }
    `)).toThrow(/^No public member 'nope' in 'C'$/);
  });

  it('a write to a member the class doesn\'t declare', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @w! = { C.nope <- 1 } } ^ { @pub *Integer = 1 }
    `)).toThrow(/^No public member 'nope' in 'C'$/);
  });
});

describe('class scope — sigils after a dot', () => {
  it('`~` is a syntax error', () => {
    expect(() => compileTree(`
      C = (seed Integer) -> *{ @r = { return C.~prot } } ^ { prot *Integer = 1 }
    `)).toThrow(/^Unexpected '~' \(line 2\)$/);
  });

  it('`~` is a syntax error anywhere but `~>`', () => {
    expect(() => compileTree(`
      @go = {
        x Integer = ~1
        return x
      }
    `)).toThrow(/^Unexpected '~' \(line 3\)$/);
  });
});

describe('a class member reached by name — the update operator', () => {
  it('a class cell of a built-in scalar has no update: <- writes it', () => {
    expect(() => compileTree(`
      @Nested = actor {
        @pub *Integer = 1
        new = (seed Integer) -> *{
          @updatePub! = { @Nested.pub <| 9 }
        }
      }
    `)).toThrow("'@pub <| …': '@pub' holds an Integer, which has no update; '@pub <- …' writes it");
  });
});
