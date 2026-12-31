import { compileTree, functionIn, printContract } from '../helpers.js';

// A set on a name bound to an actor (`x <- 7`) is the actor's `set`, whatever holds the name: the
// file, a class, the actor the class is declared in, the body. It goes to the actor the name holds,
// read as a call's receiver is (src/validate.js lowerPointerWrites, src/outer_reads.js).
describe('a set on a held actor', () => {
  const tree = compileTree(`
    Box = (s Integer) -> *{
      v *Integer = s
      set = (n Integer) -> { v <- n }
      @v = { return v }
    }
    x = Box(0)
    @file! = { x <- 7 }
    C = () -> *{
      y = Box(1)
      @own! = { y <- 7 }
      @outer! = { x <- 8 }
    }
    @local! = {
      z = Box(2)
      z <- 9
    }
  `);
  const sets = (name, actor) => functionIn(tree, name, actor).body.filter(s => s.type === 'ActorSetStatement').map(printContract);

  it('goes to the actor the name holds, of its class', () => {
    expect([...sets('@file!'), ...sets('@own!', 'C'), ...sets('@outer!', 'C'), ...sets('@local!')]).toEqual([
      'x <- the actor x, a Box',
      'y <- the actor y, a Box',
      'x <- the actor x to static x in (file), 1 up, a Box',
      'z <- the actor z, a Box',
    ]);
  });
});
