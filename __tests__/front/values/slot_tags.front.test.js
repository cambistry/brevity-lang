import { compileTree, functionIn, printContract } from '../helpers.js';

// Each reply slot's wire tag, decided once in the front end (src/slot_tags.js;
// notes/codegen-decides-nothing-2026-12-22.md, decision 1): its type's where it's one type, read off
// its value where its type is a union or admits Anything, a Tuple held whole as the reply by its
// shape, a function's own where it was declared wider than it, self's "my class". No slot holds a
// Tuple (notes/tuples-don-t-nest-2026-12-24.md).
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
      return t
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

  it("is a Tuple's shape, read off it, where the reply is that Tuple held whole", () => {
    expect(printContract(reply('@held'))).toBe('reply forwards nothing, its field nothing, tagged its whole shape, else ["Integer",{"a":"Text"}]');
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
    expect(printContract(lambda)).toMatch(/, slots tagged "Integer"$/);
  });
});
