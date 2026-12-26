import { compileTree } from '../helpers.js';

describe('a pointer — what it refuses', () => {
  it("a bare write sends the actor's set, so a class without one refuses it", () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      C = () -> *{
        @peer *class | null = null
        n *Integer = 0
        @g! = { n <- 1 }
        @f = () -> 1
      }

            @f = { c = *T(1); c <- T(2); return 1 }
    `)).toThrow("'c' points to a T, which has no 'set': repoint it with '*c <- …'");
  });

  it('a bare write to a name bound to an actor without a set is refused', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      C = () -> *{
        @peer *class | null = null
        n *Integer = 0
        @g! = { n <- 1 }
        @f = () -> 1
      }

            @f = { t = T(1); t <- 2; return 1 }
    `)).toThrow("'t' names a T, which has no 'set', so 't <- …' has nothing to send to");
  });

  it('a name bound to an actor is not a cell, so it is not repointed', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      C = () -> *{
        @peer *class | null = null
        n *Integer = 0
        @g! = { n <- 1 }
        @f = () -> 1
      }

            @f = { t = T(1); *t <- T(2); return 1 }
    `)).toThrow("'t' names a T, not a cell, so it can't be repointed: '*t <- …' needs 't *T'");
  });

  it('a value cell is written without the star', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      C = () -> *{
        @peer *class | null = null
        n *Integer = 0
        @g! = { n <- 1 }
        @f = () -> 1
      }

            @f = { n *Integer = 1; *n <- 2; return n }
    `)).toThrow("'n' holds a value, not an actor, so it's written 'n <- …', not '*n <- …'");
  });

  it('a repointing takes one value', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      C = () -> *{
        @peer *class | null = null
        n *Integer = 0
        @g! = { n <- 1 }
        @f = () -> 1
      }

            @f = { c = *T(1); *c <- 1, 2; return 1 }
    `)).toThrow("'*c <- …' repoints a cell, so it takes one value");
  });

  it('a subscription to a pointer names the cell', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      C = () -> *{
        @peer *class | null = null
        n *Integer = 0
        @g! = { n <- 1 }
        @f = () -> 1
      }

            D = () -> *{
              @peer *class | null = null
              seen *Integer = 0
              @watch. = { sub @peer, (p) -> { seen <- 1 } }
            }
    `)).toThrow("'@peer' is the D it points to, and an actor isn't a cell: subscribe to the pointer as 'sub *@peer, …'");
  });

  it('a subscription to a value cell has no star', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      C = () -> *{
        @peer *class | null = null
        n *Integer = 0
        @g! = { n <- 1 }
        @f = () -> 1
      }

            D = () -> *{
              @n *Integer = 0
              seen *Integer = 0
              @watch. = { sub *@n, (v) -> { seen <- 1 } }
            }
    `)).toThrow("'@n' holds a value, not an actor, so it's subscribed to as 'sub @n, …'");
  });

  it('a call through a pointer that may be null is guarded', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      C = () -> *{
        @peer *class | null = null
        n *Integer = 0
        @g! = { n <- 1 }
        @f = () -> 1
      }

            D = () -> *{
              @peer *class | null = null
              @go! = { @peer.g!() }
              @g! = { x = 1 }
            }
    `)).toThrow("'@peer' may be null, so a call through it is guarded: 'if (@peer) { … }'");
  });
});
