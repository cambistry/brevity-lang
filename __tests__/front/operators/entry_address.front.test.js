import { compileTree, functionIn, printContract } from '../helpers.js';

// A granted entry's address (`*c[k]`, src/entry_grants.js): its object is read as any name is, and
// the actor granting it names it where it holds it, an instance of one of the file's classes. Read
// from an enclosing actor, the object is sent for there, and is its address already.
describe("a granted entry's address", () => {
  const tree = compileTree(`
    use Svc = "./svc" as { put! (*Text, Text) => () }
    C = () -> *{
      @log *List[Text] = []
      @[key Text] = { return "#{key}!" }
      set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
    }
    c = C()
    K = () -> *{
      @k! = (k Text) -> { Svc.put!(*c[k], "v") }
    }
    kk = K()
    @inFile! = (k Text) -> { Svc.put!(*c[k], "v") }
  `);
  const entryIn = (fn, actor = null) => {
    const found = [];
    const walk = (n) => { if (n && typeof n === 'object') { if (n.type === 'EntryAddress') found.push(n); for (const [k, v] of Object.entries(n)) if (k !== 'binding') walk(v); } };
    walk(functionIn(tree, fn, actor).body);
    return found[0];
  };

  it('is named by the actor that holds its object', () => {
    expect(printContract(entryIn('@inFile!'))).toEqual('c[…], held');
  });

  it("reads its object from the enclosing actor that holds it", () => {
    expect(printContract(entryIn('@k!', 'K'))).toEqual('c to static c in (file), 1 up[…]');
  });
});
