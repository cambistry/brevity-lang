import { compileTree } from '../helpers.js';

describe('unexpected input', () => {
  it('a character with no token', () => {
    expect(() => compileTree('@f = () -> $x\n')).toThrow("Unexpected character '$' (line 1)");
  });

  it('a character with no token, on a later line', () => {
    expect(() => compileTree('@f = () -> 1\n@g = () -> 2 ` 3\n')).toThrow("Unexpected character '`' (line 2)");
  });

  it('a subscript holds a key', () => {
    expect(() => compileTree(`
      @go = {
        xs List[Integer] = [1]
        x Integer = xs[]
        return x
      }
    `)).toThrow("Expected a key in '[…]'");
  });

  it('a subscript holds one expression, and nothing after it is taken', () => {
    expect(() => compileTree(`
      @go = {
        xs List[Integer] = [1]
        x Integer = xs[0 1]
        return x
      }
    `)).toThrow("Expected RBRACKET, got NUMBER '1'");
  });

  it('a token nothing at the file level starts with', () => {
    expect(() => compileTree('**\n@get = () -> 1\n')).toThrow("Unexpected token at top level: STARSTAR '**'");
  });

  it('a leading `=`', () => {
    expect(() => compileTree('=\n@get = () -> 1\n')).toThrow("Unexpected token at top level: EQUALS");
  });

  it('two statements on one line', () => {
    expect(() => compileTree('@go = {\n  x = 1 y = 2\n  return x\n}\n')).toThrow("Expected a line break or ';' after a statement, got IDENT 'y'");
  });

  it('two statements on one line, at the file level', () => {
    expect(() => compileTree('x = 1 y = 2\n@go = () -> 1\n')).toThrow("Expected a line break or ';' after a statement, got IDENT 'y'");
  });

  it('a statement after a one-line function, on its line', () => {
    expect(() => compileTree('@go = () -> 1 2\n')).toThrow("Expected a line break or ';' after a statement, got NUMBER '2'");
  });

  it('a trailing `.` in a named function body', () => {
    expect(() => compileTree('@go = (n Integer) -> {\n  x = n\n  .\n}\n')).toThrow("Unexpected '.'");
  });

  it('a lone `&`', () => {
    expect(() => compileTree('@f = () -> & 1\n')).toThrow("Unexpected character '&' (line 1)");
  });
});

// A list's items are separated, and a comma follows an item (found by mutation.test.js).
describe('unseparated input', () => {
  it('call args with no comma', () => {
    expect(() => compileTree(`
      U = (a Integer, b Integer) -> *{}
      @f = {
        u U = U(1 2)
        return 1
      }
    `)).toThrow("Expected ',' between args, got NUMBER '2'");
  });

  it('a doubled comma in call args', () => {
    expect(() => compileTree(`
      U = (a Integer, b Integer) -> *{}
      @f = {
        u U = U(1, , 2)
        return 1
      }
    `)).toThrow("Unexpected ',' in args");
  });

  it('list elements with no comma', () => {
    expect(() => compileTree('@f = () -> [1 1, 2]\n')).toThrow("Expected ',' between list elements, got NUMBER '1'");
  });

  it('a leading comma in a list', () => {
    expect(() => compileTree('@f = () -> [, 2]\n')).toThrow("Unexpected ',' in list elements");
  });

  it('a doubled comma in params', () => {
    expect(() => compileTree('@f = (a Integer, , b Integer) -> a\n')).toThrow("Unexpected ',' in the list");
  });

  it('a comma after a line break, which already separates entries', () => {
    expect(() => compileTree(`
      @f = (a Integer
        , b Integer) -> a
    `)).toThrow("Unexpected ',' in the list: a line break already separates its entries");
  });

  it('params on one line with no comma', () => {
    expect(() => compileTree(`
      @add = (
        a Integer        b Integer
      ) -->
        return a + b
      end @add
    `)).toThrow("Expected ',' between params, got IDENT 'b'");
  });

  it('object elements with no comma', () => {
    expect(() => compileTree(`
      @g = () -->
        s = x: 5, y: 10 10
        return s
      end @g
    `)).toThrow("Expected ',' between elements, got NUMBER '10'");
  });

  it('a reply opened with `(` and not closed', () => {
    expect(() => compileTree('@go = { return (7, 8 }\n')).toThrow("Expected RPAREN, got RBRACE");
  });

  it('a type declaration and the next one on its line', () => {
    expect(() => compileTree('term Sink(n: Integer) @go = () -> 1\n')).toThrow("Expected a line break or ';' after a statement, got AT");
  });

  it('a type\'s fields with no comma', () => {
    expect(() => compileTree('term P(Integer y Integer)\n@go = () -> 1\n')).toThrow("Expected a line break or ',' between fields, got IDENT 'y'");
  });

  it('a doubled comma in a type\'s fields', () => {
    expect(() => compileTree('term P(Integer, , Integer)\n@f = () -> 1\n')).toThrow("Unexpected ',' in fields");
  });

  it('header entries on one line with no comma', () => {
    expect(() => compileTree(`
      *(
        t Text      limit: Integer
      ) -->
    `)).toThrow("got IDENT 'limit'");
  });

  it('a leading comma in a header', () => {
    expect(() => compileTree(`
      *(
        , t Text
        limit: Integer
      ) -->
      @first = () -> t
    `)).toThrow();
  });

  it('a leading or doubled comma in a document', () => {
    expect(() => compileTree('use Svc = "./svc" as {, \n get () -> (Integer) }\n@f = () -> 1\n')).toThrow("Unexpected ','");
    expect(() => compileTree('use Svc = "./svc" as (a: Integer) -> *{ get () -> (, Text) }\n@f = () -> 1\n')).toThrow("Unexpected ','");
  });

  it('a stray token after a signature in an interface', () => {
    expect(() => compileTree('B = (inner { @get (key: Text) -> + (result: Text) }) -> *{}\n@f = () -> 1\n')).toThrow("Unexpected PLUS '+' after '@get' in an interface");
  });

  it('`->` with nothing after it at the end of a constructor block', () => {
    expect(() => compileTree('C = () -> *{\n  @a = () -> 1\n  -> }\n@f = () -> 1\n')).toThrow();
  });
});

// A declaration needs its `=`. A name without one is a value, which nothing uses.
describe('a name with no `=`', () => {
  it('`f -> x` is a one-param function value, which nothing uses: it declares nothing', () => {
    expect(() => compileTree(`
      f -> true
      @g = () -> 1
    `)).toThrow("'{ … }', a function, is a value, and nothing uses it: bind it, return it, or remove it (line 2)");
  });

  it('`f (n Integer) -> x` is a call with no comma', () => {
    expect(() => compileTree('f (n Integer) -> n + 1\n')).toThrow("Expected ',' between args, got IDENT 'Integer'");
  });

  it('a lone name is a value, and has to be bound', () => {
    expect(() => compileTree('count42\n')).toThrow("'count42' is not defined (line 1)");
  });

  it('a name, then `=` alone on the next line, is no declaration', () => {
    expect(() => compileTree(`
      Box
        =
        @label = () -> "x"
    `)).toThrow();
  });

  it('`name = *Type` takes the type\'s args', () => {
    expect(() => compileTree('Box = (v Integer) -> *{ @v = () -> v }\nb = *Box Box(42)\n@go = () -> 1\n')).toThrow("Expected LPAREN, got IDENT 'Box'");
  });

  it('a `[` after a space is not a subscript', () => {
    expect(() => compileTree('@f = (xs List) -> result: xs [0]\n')).toThrow("Expected a line break or ';' after a statement, got LBRACKET");
  });

  it('two lists with no comma between', () => {
    expect(() => compileTree('@f = () -> result: [[1, 2] [3]]\n')).toThrow("Expected ',' between list elements, got LBRACKET");
  });
});

// A parse error names the line it was met on, and the token as it was written: its
// type, and its text when it has some.
describe('where a parse error is', () => {
  it('names its line', () => {
    expect(() => compileTree(`
      @a = () -> 1
      @b = { f(1 :columns) }
    `)).toThrow("Expected ',' between args, got SIGIL 'columns' (line 3)");
  });

  it('shows a token with no text by its type alone', () => {
    expect(() => compileTree(`
      @a = {
        x = (
      }
    `)).toThrow('Unexpected token in expression: NEWLINE (line 3)');
  });

  it('inside a body, on the line of the token it names', () => {
    expect(() => compileTree(`
      @go = {
        i *Integer = 0
        repeat while (i < 3) { grid }
      }
    `)).toThrow("Unexpected token in while body: IDENT 'grid' (line 4)");
  });
});
