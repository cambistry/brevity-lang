import { compileTree, functionIn } from '../helpers.js';

describe('catch — compile errors', () => {
  it('rejects shadowing an active label', () => {
    const src = `
      @t. = () -->
        catch #a {
          catch #a { }
        }
        return
      end @t
    `;
    expect(() => compileTree(src)).toThrow(/shadows outer/);
  });

  it('rejects mixing void and value invocations of the same label', () => {
    const src = `
      @t. = () -->
        catch #m {
          if (true) #m
          if (false) #m(1)
          0
        }
        return
      end @t
    `;
    expect(() => compileTree(src)).toThrow(/Inconsistent #m/);
  });

  it('rejects mismatched end #label', () => {
    const src = `
      @t = () -->
        x *Integer = 0
        #a repeat while x < 5 {
          x <- x + 1
        }
        end #b
        return :x
      end @t
    `;
    expect(() => compileTree(src)).toThrow("'end #b' does not match opening #a");
  });
});

// A `catch` that gives no value: a line of it that gives one gives it to no one, so it's a
// statement (src/branch_order.js), its last line among them; an `if` holding the label's exit and
// the exit itself stay as written.
describe("a void catch's lines", () => {
  const tree = compileTree(`
    n *Integer = 0
    @go. = (c Boolean) -->
      catch #a {
        if (c) #a
        over([1, 2]) (e Integer) -> { n <- n + e }
      }
    end @go.
  `);

  it('are statements, the last one included', () => {
    const body = functionIn(tree, '@go.').body.find(s => s.expr?.type === 'CatchExpr').expr.body;
    expect(body.map(s => `${s.type} ${s.expr?.type}`)).toEqual(['ImplicitReturn IfExpr', 'ExprStatement OverExpr']);
  });
});
