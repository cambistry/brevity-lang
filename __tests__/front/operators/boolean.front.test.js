import { compileTree, functionIn } from '../helpers.js';

describe('and, or, not — compile errors', () => {
  it('an operand that isn\'t a Boolean', () => {
    expect(() => compileTree(`
      @f = (k Integer) -> { return k and true }
    `)).toThrow("'and' takes Booleans: this operand is 'Integer'");
  });

  it('not on a Text', () => {
    expect(() => compileTree(`
      @f = (t Text) -> { return not t }
    `)).toThrow("'not' takes Booleans: this operand is 'Text'");
  });

  it('a keyword is not a name', () => {
    expect(() => compileTree(`
      @f = () -> {
        or Integer = 1
        return or
      }
    `)).toThrow();
  });
});

// The right side of an `and` or an `or` runs only when the left doesn't settle it, so an `as` in it
// is bound within that side, never before the statement.
describe('and, or — an `as` in the right operand', () => {
  it('is bound in the branch the right operand is', () => {
    const tree = compileTree(`
      @f = (xs List[Text]) -> { return not List.empty?(xs) and Text.contains(List.last(xs) as Text, "a") }
    `);
    const body = functionIn(tree, '@f').body;
    expect(body.map(s => s.type)).toEqual(['Assign', 'Reply']);
    const and = body[1].fields[0].expr;
    expect(and.boolOp).toBe('and');
    expect(and.then.body.map(s => `${s.type} ${s.name ?? ''}`.trim())).toEqual(['Assign __asarg0', 'ImplicitReturn']);
  });
});
