import { compileTree, functionIn, printContract } from '../helpers.js';

// Braces group statements; an empty body is never braces (notes/map-and-collection-literals-2026-12-26.md,
// "Braces"). An empty reply is `()`, an empty silent body `...`.

describe('an empty body', () => {
  const tree = compileTree(String.raw`
    @notify. = (msg: Text) -> ...
    fire. = () -> ...
    @empty = () -> ()
    @lineal = () -->
    end @lineal
    @go = () -->
      tick. = () -> ...
      tick...
      fire...
      return v: 1
    end @go
  `);

  it("a silent function's is '...', and it gives no reply", () => {
    expect(printContract(functionIn(tree, '@notify.'))).toBe('@notify. replies null, (msg: Text) => ., as a value (msg: Text) => .');
    expect(printContract(functionIn(tree, 'fire.'))).toBe('fire. replies null, () => ., as a value () => .');
  });

  it("a replying function's is '()', or a lineal body of nothing: the empty reply", () => {
    expect(printContract(functionIn(tree, '@empty'))).toBe('@empty replies null, () -> (), as a value () -> ()');
    expect(printContract(functionIn(tree, '@lineal'))).toBe('@lineal replies null, () -> (), as a value () -> ()');
  });
});

describe('empty braces are never a body — compile errors', () => {
  const refusal = "Empty braces are not a body: an empty reply is '()', and an empty silent body is '...'";

  it("a replying function's", () => {
    expect(() => compileTree('@f = () -> { }')).toThrow(refusal);
  });

  it("a silent function's", () => {
    expect(() => compileTree('@notify. = (msg: Text) -> {}')).toThrow(refusal);
  });

  it("a function's with no params", () => {
    expect(() => compileTree('fire. = {}')).toThrow(refusal);
  });

  it("a lambda's", () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        fn = () -> {}
        return v: 1
      end @go
    `)).toThrow(refusal);
  });

  it("an if's branch", () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        if (c) {}
        return v: 1
      end @go
    `)).toThrow(refusal);
  });

  it('braces holding only blank lines and a comment', () => {
    expect(() => compileTree(String.raw`
      @f = () -> {

        \ nothing yet
      }
    `)).toThrow(refusal);
  });

  it('braces as a value', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        x = {}
        return v: 1
      end @go
    `)).toThrow(refusal);
  });
});

// An actor's members are no body: a class with none of its own is `*{}`, and a singleton layer `^ { }`.
describe('empty members stay', () => {
  it('a constructor, a subclass and a singleton layer with no members', () => {
    expect(() => compileTree(String.raw`
      A = () -> *{} ^ { }
      B = A ^ *{}
      @go = () -> 1
    `)).not.toThrow();
  });
});

describe("'...' and '()' as the body of the other kind — compile errors", () => {
  it("a silent function's '-> ()': it gives no reply", () => {
    expect(() => compileTree('@notify. = (msg: Text) -> ()')).toThrow("'@notify.' is silent, so it gives no reply, not even '()': its empty body is '...'");
  });

  it("a replying function's '-> ...'", () => {
    expect(() => compileTree('@f = () -> ...')).toThrow("'@f' replies, so its body can't be '...': an empty reply is '()'");
  });

  it("a '!' function of '()' writes nothing", () => {
    expect(() => compileTree('@go! = () -> ()')).toThrow("'@go!' never writes, so it shouldn't be named with '!'");
  });
});
