import { compileTree } from '../helpers.js';

describe('use — errors', () => {
  it('with nothing after it', () => {
    expect(() => compileTree(`
      use
      @get = () -> 1
    `)).toThrow(`'use' takes a binding or names: 'use HTML', 'use Svc = "./svc"'`);
  });

  it('a shorthand whose last segment is quoted', () => {
    expect(() => compileTree(`
      use HTML::"my-el"
      @get = () -> 1
    `))
      .toThrow(`'use HTML::"my-el"' has nothing to bind: its last segment isn't a name — write 'use myEl = HTML::"my-el"'`);
  });

  it('shorthands and a binding in one statement', () => {
    expect(() => compileTree(`
      use HTML, d = x
      @get = () -> 1
    `)).toThrow("'use HTML, d = x': a statement is either names ('use HTML, document') or one binding ('use … = source')");
    expect(() => compileTree(`
      use :div = HTML, span
      @get = () -> 1
    `)).toThrow("'use :div = HTML, span': a statement is either names ('use HTML, document') or one binding ('use … = source'), not both");
  });

  it('a destructure by position', () => {
    expect(() => compileTree(`
      use a, b = X
      @get = () -> 1
    `)).toThrow("a 'use' destructure is by name");
  });

  it('a shape claimed twice', () => {
    expect(() => compileTree(`
      use Lib Thing = "./lib" as { n () -> (Integer) }
      @get = () -> 1
    `))
      .toThrow(`'use Lib Thing = "./lib" as { n () -> (Integer) }' claims its shape twice`);
  });

  it('a source of three segments', () => {
    expect(() => compileTree(`
      use x = a::b::c
      @get = () -> 1
    `))
      .toThrow("'use x = a::b::c': a source of more than two segments isn't supported yet");
  });

  it('a value from a quoted source', () => {
    expect(() => compileTree(`
      use n Integer = "./a"
      @get = () -> n
    `))
      .toThrow(`'use n Integer = "./a"': a value's source is a name, not '"./a"'`);
  });

  it('a whole-file actor { … } after a `use`', () => {
    expect(() => compileTree(`
      use document
      actor {
        @get = () -> 1
      }
    `)).toThrow(/a whole-file 'actor \{ … \}' must open the file/);
  });

  it('a dependency entry in a factory\'s params', () => {
    expect(() => compileTree(`
      *(
        n Integer
        "./svc": Svc
      ) -->
      @get = () -> n
    `)).toThrow(`A '*' file header is a factory's params and takes no DI ('"./svc"') — declare DI with 'use' in the constructor body`);
  });
});

// Documents and a value the host supplies at load, in one build. One path under two names
// (`use Svc = "./svc"`, `use :Counter = "./svc"`): each reads the path's one document. A source
// may start from a dependency a `use` above binds: after `use Board = "./board"`,
// `use Board::Column` reaches `Column` in `./board`, as `use :Column = "./board"` does
// (notes/use-from-2026-12-02.md). A typed binding (`use n Integer = limit`) is a value.
describe('use — documents and values the host supplies', () => {
  const board = { public: { first: ['=f', { re: ':Column', writes: false }] }, types: { ':Column': { slug: 'Text' } } };

  it('a binding below is no binding above', () => {
    expect(() => compileTree(`
      use Board::Column
      use Board = "./board"
      @n = () -> 1
    `, { remotes: [{ path: './board', service: board }] }))
      .toThrow(`'use Board::Column' reaches 'Board' before 'use Board = "./board"' binds it — bind it above`);
  });
});
