import { compileTree, functionIn, printContract } from '../helpers.js';
import { show } from '../../../src/type_enc.js';

// A call standing where one value belongs is read as its one value, in its type (an `as`,
// src/as_check.js): given to a List or Text function, as a tuple's slot, or as what a field is
// read from. The function its
// callee names is the actor's own, a local, a capture or a param holding one, alike; a call on an
// instance left where it's written (a short-circuit's right operand) too. A read of another
// program's comes as its type's tag (`replyAs`), no `as` of its own, but where a field is read
// from it: there it's read into its type, as a bound reply is.
describe('a call standing as one value', () => {
  const tree = compileTree(`
    use Svc = "./svc" as {
      named () -> (Named)
    }
    keys = ["a", "b"]
    top = (x Text) -> Text.before(x, ":")
    one = () -> { return 9 }
    K = () -> *{ @xs = { return [1, 2, 3] } }
    k = K()
    @args = (l Text) -> {
      sep = ":"
      keyOf = (x Text) -> Text.before(x, sep)
      run = (f (Text) -> (Text)) -> List.index_of(keys, f(l))
      a = List.index_of(keys, top(l))
      b = List.index_of(keys, keyOf(l))
      c = run((x Text) -> Text.before(x, ":"))
      return a + b + c
    }
    @lists = {
      pre = (x Text) -> Text.before(x, ":")
      nums = () -> [1, 2, 3]
      return Text.size(pre("abc:d")), reduce(0, nums(), (a Integer, b Integer) -> a + b)
    }
    @slot = {
      ...t = (one(), 6)
      x, y = t
      return x + y
    }
    @right = {
      b = false or List.size(k.xs()) == 3
      return b
    }
    term Named(name: Text)
    named = (t Text) : Named -> Named(name: t)
    @field = (t Text) -> {
      local = (u Text) : Named -> Named(name: u)
      return named(t).name, local(t).name, Svc.named().name
    }
  `);
  const calls = (node, out = [], seen = new Set()) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return out;
    seen.add(node);
    if (node.type === 'AsExpr' && (node.expr?.type === 'FunctionCallExpr' || node.expr?.type === 'DotCallExpr')) out.push(`${node.expr.callee?.name ?? node.expr.method}() ${printContract(node)}`);
    for (const [key, v] of Object.entries(node)) if (key !== 'binding' && key !== 'declares') calls(v, out, seen);
    return out;
  };

  it("given to a List function: an own function's, a local's, a capture's, a param's", () => {
    expect(calls(functionIn(tree, '@args').body)).toEqual(['f() as Text "Text"', 'top() as Text "Text"', 'keyOf() as Text "Text"']);
  });

  it("as a size's value, as the list a List function walks", () => {
    expect(calls(functionIn(tree, '@lists').body)).toEqual(['pre() as Text "Text"', 'nums() as List[Integer] {"l":"Integer"}']);
  });

  it("as a tuple's slot", () => {
    expect(calls(functionIn(tree, '@slot').body)).toEqual(['one() as Integer "Integer"']);
  });

  it("on an instance, in a short-circuit's right operand", () => {
    expect(calls(functionIn(tree, '@right').body)).toEqual(['xs() as List[Integer] {"l":"Integer"}']);
  });

  it("as what a field is read from: an own function's, a local's, a file's it uses", () => {
    expect(calls(functionIn(tree, '@field').body).map(c => c.split(' {')[0])).toEqual(['named() as Named', 'local() as Named', 'named() as Named']);
  });
});

// An `if` taken apart whose branches give several values: a branch of one value is a tuple of it,
// as `(5, 6)` is a tuple of two, and a call there is its one value as any slot's is. One held
// whole as one value of `Anything` keeps its branch as it is (values/slot_tags.front.test.js).
describe("a taken-apart if's branch of one value", () => {
  const tree = compileTree(`
    pair = () -> { return 1, 2 }
    one = () -> { return 9 }
    @go = (m Integer) -> {
      x, ... = if (m == 0) pair() else if (m == 1) one() else 5
      return x
    }
  `);
  const d = functionIn(tree, '@go').body.find(s => s.type === 'DestructureAssign');
  const value = (br) => br.expr ?? br.body.at(-1).expr;

  it('is a tuple of it; a call there, its one value', () => {
    expect(printContract(d.source)).toBe('if (Integer, Integer) | Integer tuple');
    expect(show(value(d.source.then).ty)).toBe('(Integer, Integer)');
    expect(show(value(d.source.else.then).ty)).toBe('(Integer)');
    expect(printContract(value(d.source.else.then).args[0].expr)).toBe('as Integer "Integer"');
    expect(show(value(d.source.else.else).ty)).toBe('(Integer)');
    expect(value(d.source.else.else).args[0].expr.type).toBe('IntLiteral');
  });
});

// An own call given to another actor's call is bound first, just ahead of its own statement: in a
// loop's body, there, each pass (src/as_check.js hoistOwnCallArgs).
describe("an own call given to another actor's, in a loop", () => {
  const tree = compileTree(`
    K = () -> *{ @echo = (t Text) -> t }
    k = K()
    url = (n Integer) -> "/#{n}"
    got *List[Text] = []
    keep! = (t Text) -> { got <- List.append(got, t) }
    @loop! = {
      i *Integer = 0
      repeat while i < 2 {
        i <- i + 1
        keep!(k.echo(url(i)))
      }
      return got
    }
  `);
  const body = functionIn(tree, '@loop!').body;
  const loop = body.find(s => s.type === 'WhileStatement');
  // The statements of \`list\` that call \`url\`, a bind's by its contract.
  const callsUrl = (n, seen = new Set()) => !!n && typeof n === 'object' && !seen.has(n) && (seen.add(n), n.type === 'FunctionCallExpr' && n.callee?.name === 'url'
    || Object.entries(n).some(([key, v]) => key !== 'binding' && key !== 'declares' && callsUrl(v, seen)));
  const binds = (list) => list.filter(s => s.type === 'Assign' && callsUrl(s.value)).map(printContract);

  it('is bound in the body, not ahead of the loop', () => {
    expect(binds(body)).toEqual([]);
    expect(binds(loop.body)).toEqual(['asraw2_asraw1_a Text declared']);
  });
});
