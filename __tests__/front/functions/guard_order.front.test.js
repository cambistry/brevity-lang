import { compileTree, functionIn } from '../helpers.js';

// What follows a guard runs only on the path past it (src/branch_order.js): the rest of the body is
// the guard's `else`, whatever it holds, so no target runs it before the guard. A guard followed
// only by a reply has none. Each statement of the body, and of the guard's `else`, by its kind and
// the name it binds.
const kinds = (body) => body.map(s => (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr'
  ? `guard, else ${s.expr.else ? `[${kinds(s.expr.else.body).join(', ')}]` : 'none'}` : `${s.type}${s.name ? ` ${s.name}` : ''}`));

describe('the statements after a guard', () => {
  it('are its else: a reply taken apart, an actor made, a function bound; past two guards, each its own, answered at a construction', () => {
    const tree = compileTree(`
      two = () -> { return 1, 2 }
      Box = (n Integer) -> *{ @get = { return n } }
      @destructures = (k Integer) -> {
        if k <= 1 { return 0 }
        a, b = two()
        return a + b
      }
      @makes = (k Integer) -> {
        if k <= 1 { return 0 }
        b = Box(k)
        return b.get()
      }
      @bindsFn = (k Integer) -> {
        if k <= 1 { return 0 }
        g = (x Integer) -> x + k
        return g(1)
      }
      @twoGuards = (k Integer) -> {
        if k <= 1 { return 0 }
        a, b = two()
        if k <= 2 { return a }
        return b
      }
    `);
    expect(kinds(functionIn(tree, '@destructures').body)).toEqual(['Assign k', 'guard, else [DestructureAssign, Assign a, Assign b, Return]']);
    expect(kinds(functionIn(tree, '@makes').body)).toEqual(['Assign k', 'guard, else [Assign b, Assign asraw3_r, Return]']);
    expect(kinds(functionIn(tree, '@bindsFn').body)).toEqual(['Assign k', 'guard, else [Assign g, Return]']);
    expect(kinds(functionIn(tree, '@twoGuards').body)).toEqual(['Assign k', 'guard, else [DestructureAssign, Assign a, Assign b, guard, else none, Return]']);
  });
});
