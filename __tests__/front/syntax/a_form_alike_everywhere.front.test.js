import { compileTree, functionIn, printContract } from '../helpers.js';
import { show } from '../../../src/type_enc.js';

// A form is read alike wherever it stands: in an `if` block as at a body's top, in a cell's dot
// call as in any call, in an expression body as in braces.
describe('an inherited cell written in an if block', () => {
  const tree = compileTree(`
    @T = () -> *{} ^ { total *Integer = 5 }
    @U = @T ^ {
      @top! = { total <- total + 1 }
      @inIf! = (c Boolean) -> { if (c) { total <- total + 1 } }
      @viaBase! = (c Boolean) -> { if (c) { base::total <- 1 } }
    }
  `);
  const block = tree.actors.find(a => a.blockParent);
  const written = (name) => functionIn(tree, name, block.name).body;

  it("at the top, is the base layer's cell", () => {
    expect(printContract(written('@top!')[0].expr)).toEqual('total <- to self total late, tagged "Integer"');
  });

  it('in an if block, the same', () => {
    expect(printContract(written('@inIf!')[1].expr.then.body[0].expr)).toEqual('total <- to self total late, tagged "Integer"');
  });

  it('by base::, the same', () => {
    expect(printContract(written('@viaBase!')[1].expr.then.body[0].expr)).toEqual('total <- to static total in T_singleton, base, tagged "Integer"');
  });
});

describe("a cell's dot call", () => {
  const tree = compileTree(`
    xs *List[Text] = []
    m *Map[Text, Text] = Map()
    @list! = (v Text | null) -> {
      xs.append!(v as Text)
      return xs
    }
    @map! = (k Text, v Text | null) -> {
      m.put!(k, v as Text)
      return m
    }
    @inIf! = (v Text) -> { if (v != "") { xs.append!(v) } }
  `);

  it('reads an arg typed by as, a List', () => {
    expect(printContract(functionIn(tree, '@list!').body[0].value.args[1])).toEqual('as Text "Text"');
  });

  it('in an if block, is the cell\'s write', () => {
    const [w] = functionIn(tree, '@inIf!').body[1].expr.then.body;
    expect(`${w.type} ${w.name} ${w.value.type}`).toEqual('SetStatement xs ListMethodExpr');
  });

  it('reads an arg typed by as, a Map', () => {
    expect(printContract(functionIn(tree, '@map!').body[1].value.args[2])).toEqual('as Text "Text"');
  });
});

describe('List()', () => {
  const tree = compileTree(`
    ys *List[Integer] = List()
    @go = {
      zs List[Text] = List()
      return zs
    }
  `);

  it('is the empty List, typed by its slot', () => {
    expect(show(tree.actors[0].stateVarDecls.find(d => d.name === 'ys').typeNameEnc)).toEqual('List[Integer]');
    const [zs] = functionIn(tree, '@go').body;
    expect(`${printContract(zs)}, ${zs.value.type} of ${zs.value.elements.length}`).toEqual('zs List[Text] declared, ListLiteral of 0');
  });

  it('is refused where [] is', () => {
    expect(() => compileTree(`
      @go = {
        ys = List()
        return ys
      }
    `)).toThrow("An empty '[]' bound with no written type has no element type: write it, 'xs List[T] = []'");
  });
});

describe("a writer's expression body", () => {
  const tree = compileTree(`
    c *Integer = 0
    bump! = (x Integer) -> { c <- x }
    f! = () -> bump!(1)
    @g! = () -> bump!(2)
    @h! = { return f!() }
  `);

  it('at file level, is the braced body of its line', () => {
    expect(functionIn(tree, 'f!').body.map(s => s.type)).toEqual(['ExprStatement', 'Reply']);
  });

  it('in an actor, the same', () => {
    expect(functionIn(tree, '@g!').body.map(s => s.type)).toEqual(['ExprStatement', 'Reply']);
  });

  it('of a value, still refused', () => {
    expect(() => compileTree(`
      c *Integer = 0
      f! = () -> 5
    `)).toThrow("'f!' returns self, so a final value is discarded: declare its type, '(…) : T', to return it");
  });
});

describe("a cell of a writing function's type", () => {
  const tree = compileTree(`
    c *Integer = 0
    cs *() => self = () -> { c <- 1 }
    cd *() => . = () -> { c <- 2 }
    cu *() => () = () -> { c <- 3 }
  `);
  const cell = (name) => tree.actors[0].stateVarDecls.find(d => d.name === name);

  it('takes a lambda replying self', () => {
    expect(show(cell('cs').typeNameEnc)).toEqual('() => self');
  });

  it('takes a silent lambda', () => {
    expect(show(cell('cd').typeNameEnc)).toEqual('() => .');
  });

  it('takes a lambda replying nothing', () => {
    expect(show(cell('cu').typeNameEnc)).toEqual('() => ()');
  });

  it('of a reading type, refuses a writer', () => {
    for (const t of ['() -> self', '() -> ()']) {
      expect(() => compileTree(`
        c *Integer = 0
        cr *${t} = () -> { c <- 1 }
      `)).toThrow("'cr' takes a read-only function here, but this one writes (c <- …). Its type would need '=>'");
    }
  });
});
