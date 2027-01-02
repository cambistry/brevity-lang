import { compileTree, functionIn, printContract } from '../helpers.js';

// A call on a receiver claimed as a class in place (`(w as Box).ping()...`) is a call on the actor the
// value is asked to be, as `x = w as Box; x.ping()...` is: the receiver bound first and asked, the
// call to that bind. In a handler and in a lambda alike (src/as_check.js hoistAskedReceivers).
describe('a call on a coerced receiver', () => {
  const tree = compileTree(`
    Box = () -> *{
      k *Integer = 0
      @ping. = { k <- k + 10 }
      @k = { return k }
    }
    @bare = (an Anything) -> { return an }
    @inHandler! = {
      b = Box()
      w = @bare(b)
      (w as Box).ping()...
      return (w as Box).k()
    }
  `);
  const lines = functionIn(tree, '@inHandler!').body.slice(2, 6).map(s => printContract(s.expr ?? s.value));

  it('asks the receiver, then calls the bind', () => {
    const [ask, ping, ask2, k] = lines;
    expect([ask, ask2]).toEqual(['as Box null asks either', 'as Box null asks either']);
    const [, pinged] = ping.match(/^\.ping\.\(\) to value (\S+) op ping\.$/);
    const [, asked] = k.match(/^\.k\(\) to value (\S+) op k, read as "Integer"$/);
    const binds = functionIn(tree, '@inHandler!').body.slice(2, 6).filter(s => s.type === 'Assign' && s.value?.ask).map(s => s.name);
    expect([pinged, asked]).toEqual(binds);
  });
});

describe('a read on a coerced receiver, its value unused', () => {
  it("is discarded in a writer, as one on a bound name is", () => {
    expect(() => compileTree(`
      Box = () -> *{
        @k = { return 1 }
      }
      @bare = (an Anything) -> { return an }
      @go! = {
        w = @bare(Box())
        (w as Box).k()
      }
    `)).toThrow("The value of '.k()' is discarded in '@go!'");
  });
});
