import { compileTree, functionIn, printContract, printSlot } from './helpers.js';
import { document as FILE } from '../../plover/file.mjs';

const remotes = [{ path: 'File', service: FILE }];

// A name's binding says what declares it, as codegen reads it (src/tree_contract.js): a bind's
// value, a header's dependency, a param, a lambda's param. A slot (a param, a destructured item)
// of no type written that its binding types is `decoded`, read by its binding's type.
describe("a name's binding", () => {
  const tree = compileTree(`
    use File
    use Remote = "./remote" as { count *Integer }
    add = (a Integer, b Integer) -> a + b
    @go = {
      f = File("./x.txt")
      :x, :y = (x: 1, y: "s")
      ns = List.map([1, 2], (k) -> k + 1)
      return add(x, 2), y, ns, f.path()
    }
    @watch. = { sub Remote.count, (v) -> { . } }
  `, { remotes });
  const go = functionIn(tree, '@go');
  const bind = (name) => go.body.find(s => s.type === 'Assign' && s.name === name);
  const items = go.body.find(s => s.type === 'DestructureAssign').pattern;
  const k = bind('ns').value.fn.params[0];
  const v = functionIn(tree, '@watch.').body[0].expr.params[0];

  it("of a bind, its value; of a header's dependency, so", () => {
    expect(printContract(bind('f').declares)).toBe('f File, value FunctionCallExpr');
    expect(printContract(bind('f').value.callee.binding)).toBe('File File, dependency');
  });

  it("of a param, so; of a lambda's, a lambda's param", () => {
    expect(functionIn(tree, 'add').params.map(p => printContract(p.declares))).toEqual(['a Integer, byParam', 'b Integer, byParam']);
    expect(printContract(k.declares)).toBe('k Integer, byParam, lambdaParam');
  });

  it('types a slot of no type written by its binding: decoded', () => {
    expect(functionIn(tree, 'add').params.map(printSlot)).toEqual(['a Integer declared', 'b Integer declared']);
    expect(printSlot(v)).toBe('v Integer decoded');
    expect(items.map(printSlot)).toEqual(['x Integer decoded', 'y Text decoded']);
  });
});

// Every name is typed where it stands, its binding's type, whether it's read or only written; a
// slot's type comes from where it's passed: an overload piped into gives its heads its args, a
// service's function as a value gives its params their document's types.
describe("a name's binding, written or passed", () => {
  const tree = compileTree(`
    use Echo = "./echo" as {
      echo (Text) -> (Text)
    }
    n *Integer = 1
    @go! = { n <- 2 }
    @piped = (k Integer) -> {
      r Integer = k |> (
        (k > 5) -> 0
        y -> y + 1
      )
      return r
    }
    @all = () -> {
      r List[Text] = List.map(["a", "b"], &Echo.echo)
      return r
    }
  `);
  const clauses = tree.actors.find(a => a.name == null).functions.filter(f => /^__clauses/.test(f.name));
  const echo = functionIn(tree, '@all').body.find(s => s.name === 'r').value;

  it("of a cell only written, its type", () => {
    expect(printContract(functionIn(tree, '@go!').body[0].binding)).toBe('n Integer');
  });

  it("of an overload's head of no type, its arg's: decoded", () => {
    expect(clauses.flatMap(f => f.params).filter(p => p.name === 'y').map(printSlot)).toEqual(['y Integer decoded']);
  });

  it("of a service's function as a value, its document's", () => {
    expect(echo.fn.params.map(printSlot)).toEqual(['__arg0 Text declared']);
  });
});
