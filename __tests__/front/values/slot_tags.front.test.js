import { compileTree, functionIn, printContract } from '../helpers.js';

// Each reply slot's wire tag, decided once in the front end (src/slot_tags.js;
// notes/codegen-decides-nothing-2026-12-22.md, decision 1): its type's where it's one type, read off
// its value where its type is a union or admits Anything, a function's own where it was declared
// wider than it, self's "my class". No slot holds a Tuple (notes/tuples-don-t-nest-2026-12-24.md): a
// Tuple held is spread, each slot by its type (notes/several-values-take-the-spread-2026-12-28.md).
describe("a reply slot's wire tag", () => {
  const tree = compileTree(`
    term Point(x: Integer, y: Integer)
    C = () -> *{
      @me = { return self, 1 }
    }
    g5 = () -> 5
    pass = (f () -> (Anything)) -> f
    @one = { return 1, "a" }
    @named = { return n: 1, t: "a" }
    @either = (b Boolean) -> {
      v Integer | Text = if (b) 1 else "a"
      return v
    }
    @any = (x Anything) -> { return x }
    two = () -> { return 1, a: "x" }
    @held = {
      ...t = two()
      return ...t
    }
    @wide = { return pass(&g5) }
    @point = { return Point(x: 1, y: 2) }
    @tail = {
      f = (x Integer) -> {
        if (x > 0) { return 1 }
        y Integer = x
        y
      }
      return f(1)
    }
    @lambda = {
      f = (x Integer) -> x + 1
      return f(1)
    }
  `);
  const reply = (name, actor = null) => functionIn(tree, name, actor).body.find(s => s.type === 'Reply' || s.type === 'Return');

  it("is its type's where it's one type: positional and named", () => {
    expect(printContract(reply('@one'))).toBe('reply forwards nothing, its field nothing, tagged "Integer", "Text"');
    expect(printContract(reply('@named'))).toBe('reply forwards nothing, its field nothing, tagged n: "Integer", t: "Text"');
    expect(printContract(reply('@point'))).toBe('reply forwards nothing, its field nothing, tagged ":Point"');
  });

  it('is read off its value where its type is a union or admits Anything', () => {
    expect(printContract(reply('@either'))).toBe('reply forwards nothing, its field nothing, tagged of its value, among Integer Text');
    expect(printContract(reply('@any'))).toBe('reply forwards nothing, its field nothing, tagged of its value, among :Point');
  });

  it("is each slot's type, where the reply is a Tuple held, spread", () => {
    expect(printContract(reply('@held'))).toBe('reply forwards nothing, its field nothing, tagged "Integer", a: "Text"');
  });

  it("is a function value's own, where its slot is declared wider than it", () => {
    expect(printContract(functionIn(tree, 'pass').body.find(s => s.type === 'Reply' || s.type === 'Return' || s.type === 'ImplicitReturn'))).toBe('reply forwards nothing, its field nothing, tagged its own, else ["%f",{"re":["Anything"],"writes":false}]');
  });

  it("is self's beside a value", () => {
    expect(printContract(reply('@me', 'C'))).toBe('reply forwards nothing, its field nothing, tagged self ":*", "Integer"');
  });

  it("is a tail value's own, as a lambda past a guard replies it", () => {
    const lambda = functionIn(tree, '@tail').body.find(s => s.value?.type === 'Function').value;
    expect(printContract(lambda.body[lambda.body.length - 1])).toBe('"Integer"');
  });

  it("is a lambda's reply's, each slot static, where its type gives them", () => {
    const lambda = functionIn(tree, '@lambda').body.find(s => s.value?.type === 'Function').value;
    expect(printContract(lambda)).toMatch(/, slots tagged "Integer", value tagged "Integer"$/);
  });
});

// A cell's and a param's wire tag, decided once with the reply slots' (src/slot_tags.js): the
// tag its value goes with wherever it's replied, published, read inside or told to subscribers.
describe("a cell's and a param's wire tag", () => {
  const tree = compileTree(`
    two = () -> { return 1, a: "x" }
    ...pair = two()
    @n *Integer = 0
    @either *Integer | Text = 1
    @put! = (v Integer) -> { @n <- v }
    Box = (size Integer, @label Text) -> *{
      @w *Integer = size
    }
    @last = { @n }
    Made = (k Integer) -> *{ }
    @made = { m = Made(1) }
    seen *Integer = 0
    Watcher = (n &Integer) -> *{
      sub n, (v Integer) -> { seen <- v * 10 }
    }
  `);
  const [file, box] = [tree.actors.find(a => !a.name), tree.actors.find(a => a.name === 'Box')];
  const cell = (a, name) => printContract(a.stateVarDecls.find(d => d.name === name));
  const notices = [];
  const walk = (n, seen = new Set()) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (n.type === 'CellNotify') notices.push(printContract(n));
    for (const v of Object.values(n)) walk(v, seen);
  };
  walk(functionIn(tree, '@put!'));

  it("is its type's, or read off its value where its type is a union", () => {
    expect(cell(file, '@n')).toBe('@n tagged "Integer"');
    expect(cell(file, '@either')).toBe('@either tagged of its value, among Integer Text');
    expect(cell(box, '@w')).toBe('@w tagged "Integer"');
  });

  it("is its shape, where a cell holds a Tuple: it's read by its slots", () => {
    expect(cell(file, 'pair')).toBe('pair tagged ["Integer",{"a":"Text"}]');
  });

  it("is a constructor's param's, published or not, and a setter's param's", () => {
    expect(box.initParams.map(printContract)).toEqual(['size tagged "Integer"', 'label tagged "Text"']);
    expect(printContract(functionIn(tree, 'set@n').params[0])).toBe('_v tagged "Integer"');
  });

  it("is a body's last expression's, as its value, a subscription callback's too", () => {
    const body = functionIn(tree, '@last').body;
    expect(printContract(body[body.length - 1])).toBe('"Integer"');
    const sub = tree.actors.find(a => a.name === 'Watcher').initBody.find(s => s.expr?.type === 'SubscribeCall').expr;
    expect(printContract(sub.body[sub.body.length - 1])).toBe('"Integer"');
  });

  it("is a construction's reply's, the new actor", () => {
    const made = functionIn(tree, '@made').body.find(s => s.type === 'Assign').value;
    expect(printContract(made)).toBe('Made() to static Made op $new, args tagged "Integer", replies tagged "Made"');
  });

  it("is a coercion's, held as a cell", () => {
    const cast = compileTree(`
      W = (inner *) -> *{
        d = inner as { @double (n: Integer) -> (result: Integer) }
        @compute = (n: Integer) -> {
          :result Integer = d.double(n: n)
          return :result
        }
      }
    `).actors.find(a => a.name === 'W').constructorBody.find(s => s.type === 'ServiceCoercion');
    expect(printContract(cast)).toBe('d as an interface, tagged "*"');
  });

  it("goes with each notice to the cell's subscribers", () => {
    expect(notices).toEqual(['notify n tagged "Integer"']);
  });
});

// An arg's wire tag, decided once with the reply slots' (src/slot_tags.js): an own call's on the
// call (`argTags`), a message's on each arg, a dependency's field set's on the set.
describe("an arg's wire tag", () => {
  const tree = compileTree(`
    use Svc = "./svc" as { take (Anything, k: Integer) -> (Integer), pick () -> (Integer | Text) }
    use dep = "./dep" as { count *Integer }
    f = (a Integer, k: Text) -> a
    @own = (n Integer | Text) -> {
      g = (x Integer | Text) -> 1
      return f(1, k: "a"), g(n)
    }
    @sent = (n Integer | Text) -> { return Svc.take(n, k: 2) }
    @picked = { return Svc.pick() }
    @field. = { dep.count <- 3 }
    total *Integer = 0
    either *Integer | Text = 0
    W = () -> *{
      @bump! = { total <- total + 1 }
      @lit! = { either <- "a" }
    }
  `);
  const nodes = (type, fn, actor = null) => {
    const found = [];
    const walk = (n, seen = new Set()) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === type) found.push(n);
      for (const v of Object.values(n)) walk(v, seen);
    };
    walk(functionIn(tree, fn, actor));
    return found;
  };

  it("is an own call's args' types', a NamedArgsBag's by its keys, read off a value where its type is a union", () => {
    expect(nodes('FunctionCallExpr', '@own').map(printContract)).toEqual([
      'f() to self op ~f replies 1, args tagged "Integer", { k: "Text" }',
      'g() to value g replies 1, args tagged of its value, among Integer Text',
    ]);
  });

  it("is a message's args' each, positional and named", () => {
    expect(nodes('DotCallExpr', '@sent')[0].args.map(printContract)).toEqual(['tagged of its value, among Integer Text', 'k: tagged "Integer"']);
  });

  it("is an enclosing actor's cell's, where a class writes it: read off the value where it's a union", () => {
    expect([...nodes('OuterSet', '@bump!', 'W'), ...nodes('OuterSet', '@lit!', 'W')].map(printContract)).toEqual([
      'total <- to static total in (file), 1 up, tagged "Integer"',
      'either <- to static either in (file), 1 up, tagged of its value, among Integer Text',
    ]);
  });

  it("is an as clause's reply's: its type's text, a union's read off its value; a negated one's none", () => {
    const clauses = compileTree(`
      as Integer = () -> 42
      as Integer | Decimal = () -> 7
      as !Text = () -> 0
    `).actors[0].asClauses;
    expect(clauses.map(printContract)).toEqual(['as Integer tagged "Integer"', 'as Integer | Decimal tagged of its value, among Integer Decimal', 'as !Text']);
  });

  it("reads a member call's reply as its type where it's one type, and not where it's a union", () => {
    expect([...nodes('DotCallExpr', '@sent'), ...nodes('DotCallExpr', '@picked')].map(printContract)).toEqual([
      '.take() to static ./svc op take, read as "Integer"',
      '.pick() to static ./svc op pick',
    ]);
  });

  it("is a dependency's field set's value's", () => {
    expect(nodes('ActorFieldSet', '@field.').map(printContract)).toEqual(['dep.count <- tagged "Integer"']);
  });
});
