import { compileTree } from '../helpers.js';

describe('return in a constructor block — compile errors', () => {
  const rule = "A constructor block returns no value: 'return' here stands alone";

  it('return with a value', () => {
    expect(() => compileTree(`
      @Box = () -> *{
        n Integer = 1
        return n
      }
    `)).toThrow(rule);
  });

  it('return self', () => {
    expect(() => compileTree(`
      @Box = () -> *{
        @n = () -> 1
        return self
      }
    `)).toThrow(rule);
  });

  it('return ()', () => {
    expect(() => compileTree(`
      @Box = () -> *{
        @n = () -> 1
        return ()
      }
    `)).toThrow(rule);
  });

  it('return with a value in a branch', () => {
    expect(() => compileTree(`
      @Box = (k Integer) -> *{
        if (k < 0) return 0
        @n = () -> k
      }
    `)).toThrow(rule);
  });

  it('the file opener return with a value', () => {
    expect(() => compileTree(`
      *(
        x Integer
      ) -->
      return x
    `)).toThrow(rule);
  });

  it('`ingest` is not a form', () => {
    expect(() => compileTree(`
      @Base = () -> *{
        label Text = ingest
        @label = () -> label
      }
    `)).toThrow();
  });

  it('a return before super leaves the base unbuilt', () => {
    expect(() => compileTree(`
      @Base = (n Integer) -> *{ @n = () -> n }
      @Sub = @Base ^ (k Integer) -> *{
        if (k < 0) return
        super(k * 10)
        @k = () -> k
      }
    `)).toThrow("'return' in '@Sub' leaves before 'super' builds the base");
  });
});
