import { compileTree, functionIn, printContract } from '../helpers.js';
import { collectWarnings } from '../../../src/warnings.js';

// A function's empty body is `()` (an empty reply) or `...` (silent), and empty braces stand for
// either (notes/a-silent-tail-2026-12-28.md). Empty braces as a block of statements are an empty
// block, which does nothing: a placeholder, warned of.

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

// Empty braces where a body stands are an empty body: `() -> {}` is `() -> ()`, and a silent
// function's replies nothing (notes/a-silent-tail-2026-12-28.md). An empty Map there would have no
// type to take; a declared reply, or `as`, types the braces as one.
describe('empty braces as a body', () => {
  const tree = compileTree(String.raw`
    @f = () -> {}
    @g = {}
    @commented = () -> {

      \ nothing yet
    }
    @notify. = (msg: Text) -> {}
    fire. = {}
    @m = () : Map[Text, Integer] -> {}
    @as = () -> {} as Map[Text, Text]
    @go! = () -->
      fn = () -> {}
      fire...
      return v: 1
    end @go!
  `);

  it("a replying function's: the empty reply", () => {
    expect(printContract(functionIn(tree, '@f'))).toBe('@f replies null, () -> (), as a value () -> ()');
    expect(printContract(functionIn(tree, '@g'))).toBe('@g replies null, () -> (), as a value () -> ()');
  });

  it('braces holding only blank lines and a comment', () => {
    expect(printContract(functionIn(tree, '@commented'))).toBe('@commented replies null, () -> (), as a value () -> ()');
  });

  it("a silent function's: no reply", () => {
    expect(printContract(functionIn(tree, '@notify.'))).toBe('@notify. replies null, (msg: Text) => ., as a value (msg: Text) => .');
    expect(printContract(functionIn(tree, 'fire.'))).toBe('fire. replies null, () => ., as a value () => .');
  });

  it('a declared Map reply, or an as, types the braces as the empty Map', () => {
    expect(printContract(functionIn(tree, '@m'))).toBe('@m replies ["Map[Text, Integer]"], () -> (Map[Text, Integer]), as a value () -> (Map[Text, Integer])');
    expect(printContract(functionIn(tree, '@as'))).toBe('@as replies ["Map[Text, Text]"], () -> (Map[Text, Text]), as a value () -> (Map[Text, Text])');
  });
});

describe('empty braces as a value — compile errors', () => {
  it('bound with no written type', () => {
    expect(() => compileTree(String.raw`
      @go = () -->
        x = {}
        return v: 1
      end @go
    `)).toThrow("An empty Map bound with no written type has no key or value type: write it, 'm Map[K, V] = {}'");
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
