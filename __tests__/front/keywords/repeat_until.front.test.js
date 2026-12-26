import { compileTree } from '../helpers.js';

describe('repeat until — compile errors (repeat is non-assignable)', () => {
  it('cannot bind a `repeat until` to a name', () => {
    expect(() => compileTree(`
      @test = () -->
        x *Integer = 5
        y = repeat until x <= 0 { x <- x - 1 }
        return :y
      end @test
    `)).toThrow(/repeat|unexpected.*expression/i);
  });

  it('cannot use a `repeat until` as a reply field value', () => {
    expect(() => compileTree(`
      @test = () -->
        x *Integer = 5
        return result: (repeat until x <= 0 { x <- x - 1 })
      end @test
    `)).toThrow(/repeat|unexpected.*expression/i);
  });

  it('cannot bind the result of a tail-repeat-until lambda (void)', () => {
    expect(() => compileTree(`
      @test = () -->
        x *Integer = 5
        fn! = {
          repeat until x <= 0 {
            x <- x - 1
          }
        }
        result = fn!()
        return :result
      end @test
    `)).toThrow(/cannot.*bind|unassignable|\(\)/i);
  });
});
