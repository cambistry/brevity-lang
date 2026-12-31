import { extract } from '../../../index.js';
import { compileTree, functionIn } from '../helpers.js';

// A grant reaches a callee whose params are known here: a function of this file, one a document
// describes (written where its dependency is declared, the file's own, or a coercion's), and goes
// as the entry's address there (src/entry_grants.js). One known only by value is refused.
const svc = extract(`
  @put! = (x *Text, v Text) -> { x <- v }
  @look = (x &Text) -> "<#{x}>"
`).interface.service;

const entries = `
  C = () -> *{
    @log *List[Text] = []
    @[key Text] = { return key }
    set @[key Text] = (v Text) -> { @log <- List.append(@log, v) }
  }
  c = C()
`;

describe("a ref param in a file's own document", () => {
  it('is its ref type', () => {
    expect(svc.public['put!']).toEqual([{ args: ['*Text', 'Text'], re: [':*'], writes: true }]);
    expect(svc.public.look).toEqual([{ args: ['&Text'], re: ['Text'], writes: false }]);
  });
});

describe('a grant to a callee a document describes', () => {
  const tree = compileTree(`
    use Svc = "./svc"
    ${entries}
    @go! = (k Text) -> { Svc.put!(*c[k], "v") }
    @coerced! = (a Actor, k Text) -> {
      b = a as { put! (*Text) => () }
      b.put!(*c[k])
    }
  `, { remotes: [{ path: './svc', service: svc }] });
  const granted = (fn) => functionIn(tree, fn).body.flatMap(s => s.expr?.args ?? []).map(a => a.expr).find(e => e?.grantOf);

  it("the file's own document: the entry's address, its grant the document's", () => {
    expect(granted('@go!')).toMatchObject({ type: 'EntryAddress', object: 'c', grantOf: { sigil: '*', of: 'Text' } });
  });

  it("a coercion's interface", () => {
    expect(granted('@coerced!')).toMatchObject({ type: 'EntryAddress', object: 'c', grantOf: { sigil: '*', of: 'Text' } });
  });
});

describe('a grant to a callee a document describes — compile errors', () => {
  it("the file's own document, to a '&' param", () => {
    expect(() => compileTree(`
      use Svc = "./svc"
      ${entries}
      @go! = (k Text) -> { Svc.look(*c[k]) }
    `, { remotes: [{ path: './svc', service: svc }] })).toThrow("'*c[…]' grants writes, and 'Svc.look''s param 1 isn't a '*' param");
  });

  it("a coercion's interface, to a param that isn't a ref param", () => {
    expect(() => compileTree(`
      ${entries}
      @go! = (a Actor, k Text) -> {
        b = a as { put! (Text) => () }
        b.put!(*c[k])
      }
    `)).toThrow("'*c[…]': 'b.put!''s param 1 isn't a ref param");
  });
});

// Its params aren't known here, so neither is whether it takes the grant.
describe('a grant to a callee known only by value — compile errors', () => {
  it('a param holding a function', () => {
    expect(() => compileTree(`
      held! = (f Function, n *Integer) -> { f(*n) }
      @go = { return 1 }
    `)).toThrow("'*n': 'f' is held as a value, so its params aren't known here: pass a function that makes the call, '() -> { …(*n) }'");
  });

  it('a local holding one read from a List, granted an entry', () => {
    expect(() => compileTree(`
      ${entries}
      @go! = (fs List[Function], k Text) -> {
        f = List.first(fs)
        f(*c[k])
      }
    `)).toThrow("'*c[…]': 'f' is held as a value, so its params aren't known here: pass a function that makes the call, '() -> { …(*c[…]) }'");
  });

  it('an actor no document here describes', () => {
    expect(() => compileTree(`
      ${entries}
      @go! = (a Actor, k Text) -> { a.put!(*c[k]) }
    `)).toThrow("'*c[…]': 'a.put!' is sent to an actor no document describes, so its params aren't known here: pass a function that makes the call, '() -> { …(*c[…]) }'");
  });
});
