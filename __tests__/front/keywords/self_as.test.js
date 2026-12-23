import { compileTree } from '../helpers.js';

describe('as — compile errors', () => {
  it('no matching as clause → compile-time error', () => {
    expect(() => compileTree(`
      One = *() -->
        as Integer = () -> 1
        as Text = () -> "one"
        @ping = () -> pong: "ok" as Text
      end One

      @test = () -->
        d Decimal = One()
        return d as Decimal
      end @test
    `)).toThrow(/No matching 'as' clause in actor 'One' for type 'Decimal'/);
  });

  it("a clause takes no 'self'", () => {
    expect(() => compileTree(`
      One = *() -->
        self as Integer = () -> 1
      end One
      @go = () -> 1
    `)).toThrow();
  });

  it("a type's clause takes no 'self'", () => {
    expect(() => compileTree(`
      term Lines(Text) {
        self as Integer = (lines) -> 1
      }
      @go = () -> 1
    `)).toThrow();
  });
});
