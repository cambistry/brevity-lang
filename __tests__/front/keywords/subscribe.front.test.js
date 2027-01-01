import { compileTree, functionIn, printContract } from '../helpers.js';

describe('sub — compile errors', () => {
  it('a method spelling of a subscription is an ordinary bad call', () => {
    expect(() => compileTree(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { c.val.subscribe (v) { last <- v } }
    `)).toThrow();
  });

  it('a method spelling with args is an ordinary bad call', () => {
    expect(() => compileTree(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { c.val.subscribe(p: 1) (v) -> { last <- v } }
    `)).toThrow();
  });

  it('`subscribe` called as a function is an ordinary bad call', () => {
    expect(() => compileTree(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { subscribe(c.val) (v) -> { last <- v } }
    `)).toThrow();
  });

  it('a reference names a function', () => {
    expect(() => compileTree(`
      C = () -> *{ @val *Integer = 0 }
      c = C()
      last *Integer = 0
      @go. = { sub c.val, &nothing }
    `)).toThrow("'sub' with '&nothing': 'nothing' is not a function here");
  });
});

// A subscription's handler takes its replies from another actor, in their wire form, as a public
// handler takes its args: each typed param is read into its type as the reply comes, a bind
// before the handler's first line, as a public handler's is (src/as_check.js checkParams).
describe("sub — a handler's typed params", () => {
  const tree = compileTree(`
    use Store = "./store"
    got *List[Text] = []
    @watch. = {
      sub Store.face, (f Store::Face, n Integer) -> { got <- f.badges }
    }
  `, { remotes: [{ path: './store', service: {
    public: { face: ['=f', { re: ['=', ':Face', 'Integer'], writes: false }] },
    types: { ':Face': { title: 'Text', badges: ['List', 'Text'] } },
  } }] });
  const handler = functionIn(tree, '@watch.').body.find(s => s.type === 'ExprStatement' && s.expr.type === 'SubscribeCall').expr;
  const reads = handler.body.filter(s => s.type === 'Assign' && s.value?.type === 'AsExpr');

  it('are each read into their type before the first line', () => {
    expect(reads.map(s => `${printContract(s)} = ${printContract(s.value)}`)).toEqual([
      'f ./store:Face declared = as ./store:Face {"t":"./store:Face","f":[["title","Text",false],["badges",{"l":"Text"},false]]}',
      'n Integer declared = as Integer "Integer"',
    ]);
    expect(handler.body.indexOf(reads.at(-1))).toBe(reads.length - 1);
  });
});
