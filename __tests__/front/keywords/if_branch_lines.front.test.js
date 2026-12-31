import { compileTree, functionIn } from '../helpers.js';

// A branch's line but its last gives its value to no one: a statement. In an `if` that stands as a
// statement, its last too, down its chain. A call there is made for what it does, whatever it
// replies, as it is in a body (src/branch_order.js).
describe("an if's branch: its lines statements, but a value if's last", () => {
  const tree = compileTree(String.raw`
    n *Integer = 0
    bump! = () -> { n <- n + 1 }
    two = () -> { return 1, 2 }
    @stands! = (k Integer) -> {
      if (k > 1) {
        two()
        bump!
      } else if (k > 0) {
        two()
      } else {
        if (k == 0) { two() }
      }
      bump!
    }
    @value = (k Integer) -> {
      v Integer = if (k > 0) {
        two()
        k
      } else 0
      return v
    }
  `);
  const kinds = (body) => body.map(s => s.type);
  const ifIn = (fn) => functionIn(tree, fn).body.find(s => s.expr?.type === 'IfExpr').expr;

  // An `if` keeps its own form (a target lowers one that returns by it), and its lines are
  // statements too.
  it('in an if that stands as a statement, each line of each branch, and of an if that ends one', () => {
    const e = ifIn('@stands!');
    expect(kinds(e.then.body)).toEqual(['ExprStatement', 'ExprStatement']);
    expect(kinds(e.else.then.body)).toEqual(['ExprStatement']);
    expect(kinds(e.else.else.body)).toEqual(['ImplicitReturn']);
    expect(kinds(e.else.else.body[0].expr.then.body)).toEqual(['ExprStatement']);
  });

  it("in a value if, each line but the last, which is the branch's value", () => {
    const e = functionIn(tree, '@value').body.find(s => s.name === 'v').value;
    expect(kinds(e.then.body)).toEqual(['ExprStatement', 'ImplicitReturn']);
  });
});
