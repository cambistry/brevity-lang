import { compileTree } from '../helpers.js';

describe('catch — compile errors', () => {
  it('rejects shadowing an active label', () => {
    const src = `
      @t. = () -->
        catch #a {
          catch #a { return }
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
