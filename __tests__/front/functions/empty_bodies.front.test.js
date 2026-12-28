import { compileTree, functionIn, printContract } from '../helpers.js';
import { collectWarnings } from '../../../src/warnings.js';

// Braces group statements; a function's empty body is never braces (notes/map-and-collection-literals-2026-12-26.md,
// "Braces"). An empty reply is `()`, an empty silent body `...`. Empty braces as a block of
// statements are an empty block, which does nothing: a placeholder, warned of.

describe('an empty body', () => {
  const tree = compileTree(String.raw`
    @notify. = (msg: Text) -> ...
    fire. = () -> ...
    @empty = () -> ()
    @lineal = () -->
    end @lineal
    @go! = () -->
      tick. = () -> ...
      tick...
      fire...
      return v: 1
    end @go!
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

// `{}` is the empty Map, everywhere (notes/map-and-collection-literals-2026-12-26.md, "Braces"):
// as a body it is that body's value, so a silent function's is a value nothing uses, and with no
// type where it stands it is refused as an untyped `[]` is.
describe("empty braces are the empty Map, no function's body — compile errors", () => {
  const untypedReply = "An empty Map replied with no declared reply has no key or value type: declare the reply, or write '{} as Map[K, V]'";
  const untypedBind = "An empty Map bound with no written type has no key or value type: write it, 'm Map[K, V] = {}'";

  it("a replying function's", () => {
    expect(() => compileTree('@f = () -> { }')).toThrow(untypedReply);
  });

  it("a silent function's", () => {
    expect(() => compileTree('@notify. = (msg: Text) -> {}')).toThrow("'{}' is a value, and nothing uses it: bind it, return it, or remove it");
  });

  it("a function's with no params", () => {
    expect(() => compileTree('fire. = {}')).toThrow(untypedBind);
  });

  it("a lambda's", () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        fn = () -> {}
        return v: 1
      end @go
    `)).toThrow(untypedReply);
  });

  it('braces holding only blank lines and a comment', () => {
    expect(() => compileTree(String.raw`
      @f = () -> {

        \ nothing yet
      }
    `)).toThrow(untypedReply);
  });

  it('braces as a value', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        x = {}
        return v: 1
      end @go
    `)).toThrow(untypedBind);
  });
});

describe('an empty block does nothing, and is warned of', () => {
  it("an if's branches, a repeat's block and a catch's", () => {
    const warnings = [];
    collectWarnings(warnings, () => compileTree(String.raw`
      @go = (c Boolean) -->
        if (c) {} else if (not c) { } else {

        }
        repeat while c {}
        catch #a {}
        return v: 1
      end @go
      @quiet. = (c Boolean) -->
        if (c) {}
      end @quiet
    `));
    const nothing = "An empty block '{}' does nothing";
    expect(warnings).toEqual([
      { message: nothing, line: 3 }, { message: nothing, line: 3 }, { message: nothing, line: 3 },
      { message: nothing, line: 6 }, { message: nothing, line: 7 }, { message: nothing, line: 11 },
    ]);
  });
});

describe('an empty block gives no value — compile errors', () => {
  const refusal = "An empty block '{}' gives no value, and this 'if' is used as one";

  it("an if bound", () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        x = if (c) {}
        return v: 1
      end @go
    `)).toThrow(refusal);
  });

  it("an if bound to a typed name, its other branch a value", () => {
    expect(() => compileTree(String.raw`
      @go = (c Boolean) -->
        x Integer = if (c) {} else { 1 }
        return v: x
      end @go
    `)).toThrow(refusal);
  });

  it("an if as a replying function's value", () => {
    expect(() => compileTree('@go = (c Boolean) -> if (c) {} else { 2 }')).toThrow(refusal);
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
  const silentEmpty = "'@notify.' is silent, so it gives no reply, not even '()': its empty body is '...'";

  it("a silent function's '-> ()': it gives no reply", () => {
    expect(() => compileTree('@notify. = (msg: Text) -> ()')).toThrow(silentEmpty);
  });

  it("a silent function's braced '()'", () => {
    expect(() => compileTree('@notify. = (msg: Text) -> { () }')).toThrow(silentEmpty);
  });

  it("a silent function's lineal '()'", () => {
    expect(() => compileTree(String.raw`
      @notify. = (msg: Text) -->
        ()
      end @notify
    `)).toThrow(silentEmpty);
  });

  it("a replying function's '-> ...'", () => {
    expect(() => compileTree('@f = () -> ...')).toThrow("'@f' replies, so its body can't be '...': an empty reply is '()'");
  });

  it("a '!' function of '()' writes nothing", () => {
    expect(() => compileTree('@go! = () -> ()')).toThrow("'@go!' never writes, so it shouldn't be named with '!'");
  });
});
