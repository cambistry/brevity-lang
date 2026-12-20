import { compileSource } from '../helpers.js';

// The compiler's warnings: what compiles but is likely a mistake. The caller passes a
// list, `compile(ast, { warnings })`, and each is pushed onto it as `{ message, line }`.
// A warning never stops a compile.

describe('compiler warnings', () => {
  it('a `!` whose name rests only on a `~>` call', () => {
    const warnings = [];
    compileSource(`
      use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
      s = Svc()
      @poke! = {
        :n Integer = s.guess()
        return self
      }
    `, { warnings });
    expect(warnings).toEqual([
      { message: "'@poke!' writes nothing itself: its '!' rests only on a call through '~>', which might not write", line: 5 },
    ]);
  });

  it('a `!` that returns its receiver\'s class but not the receiver', () => {
    const warnings = [];
    compileSource(`
      Node = () -> *{
        kids *Integer = 0
        @add_child! = (c Node) -> {
          kids <- kids + 1
          return c
        }
      }
      @go = 1
    `, { warnings });
    expect(warnings).toEqual([
      { message: "'@add_child!' returns a Node that isn't its receiver, so a chain on it acts on the one it returns: return self, or give it a name that says it returns another (as 'new_child!' would)", line: 6 },
    ]);
  });

  it('none for code that writes, or returns its receiver', () => {
    const warnings = [];
    compileSource(`
      use Svc = "./svc" as () -> *{ guess () ~> (n: Integer) }
      s = Svc()
      c *Integer = 0
      @poke! = {
        :n Integer = s.guess()
        c <- n
      }
      Node = () -> *{
        kids *Integer = 0
        @grow! = {
          kids <- kids + 1
          return self
        }
      }
    `, { warnings });
    expect(warnings).toEqual([]);
  });
});
