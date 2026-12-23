import { compileTree } from '../helpers.js';

describe('A reply `as Blob` is refused where a Blob is', () => {
  it("an actor's function's reply joined with '+'", () => {
    expect(() => compileTree(`
      @Box = () -> *{ @bytes = { return "ab" as Blob } }
      @blob = {
        b = @Box()
        x Blob = b.bytes() + b.bytes()
        return x
      }
    `)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got a Blob and a Blob");
  });

  it("a named field's value joined with Text", () => {
    expect(() => compileTree(`
      @Box = () -> *{ @named = { return (data: "ab" as Blob, n: 1) } }
      @p = {
        b = @Box()
        (data:, n:) = b.named()
        return data + "x"
      }
    `)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got a Blob and a Text");
  });

  it("a local function's reply given for Text", () => {
    expect(() => compileTree(`
      f = { return "ab" as Blob }
      @text = {
        t Text = f()
        return t
      }
    `)).toThrow(/Blob/);
  });
});
