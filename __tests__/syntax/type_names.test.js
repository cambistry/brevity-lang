import { compileSource } from '../helpers.js';

// Every name in type position is a type, or it's `'X' is not a type`
// (src/type_names.js). Types read with the type grammar, so a function type's
// field names aren't types and `List[…]`, `|`, `::` parts are.

const SVC_DOC = {
  public: { origin: [{ re: [':Point'], writes: false }] },
  types: { ':Point': [{ x: 'Integer' }] },
  ':Counter': {
    public: { $new: [{ args: ['Integer'], re: [':Counter'], writes: false }] },
    instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
  },
  ':W!': {
    public: { $new: [{ re: [':W!'], writes: true }] },
    instance: { public: { one: [{ re: ['Integer'], writes: false }] } },
  },
};
const remotes = { remotes: [{ path: './svc', service: SVC_DOC }] };

describe('a name that is not a type', () => {
  it('in an annotation', () => {
    expect(() => compileSource('x Thnig = 1\n@f = () -> 1\n')).toThrow("'Thnig' is not a type");
  });

  it('a retired type name', () => {
    expect(() => compileSource('echo = (c Class) -> c\n@f = () -> 1\n')).toThrow("'Class' is not a type");
  });

  it('a bang name', () => {
    expect(() => compileSource('x Integer! = 1\n@f = () -> 1\n')).toThrow("'Integer!' is not a type");
  });

  it('in an `as`', () => {
    expect(() => compileSource('@f = () -> 1 as Thnig\n')).toThrow("'Thnig' is not a type");
  });

  it('after `of`', () => {
    expect(() => compileSource('@f = (xs List[Thnigs]) -> 1\n')).toThrow("'Thnigs' is not a type");
  });

  it('in a union', () => {
    expect(() => compileSource('@f = (x Integer | Thnig) -> 1\n')).toThrow("'Thnig' is not a type");
  });

  it('in a function type', () => {
    expect(() => compileSource('@f = (cb (n: Integer) -> (Thnig)) -> 1\n')).toThrow("'Thnig' is not a type");
  });

  it('a public class named bare', () => {
    expect(() => compileSource('@Pub = () -> *{}\n@go = (p Pub) -> { return 1 }\n')).toThrow("'Pub' isn't in scope — the public class is '@Pub'");
  });

  it('through a dependency whose document doesn\'t declare it', () => {
    expect(() => compileSource('use Svc = "./svc" as { n () -> (Integer) }\n@f = (p Svc::Point) -> 1\n')).toThrow("'Svc::Point' is not a type");
  });

  it('in a constructor profile', () => {
    expect(() => compileSource('use Svc = "./svc" as (n: Nope) -> *{ get () -> (Integer) }\n@f = () -> 1\n')).toThrow("'Nope' is not a type");
  });

  it('in a document written here', () => {
    expect(() => compileSource('use Svc = "./svc" as { n () -> (Pointt) }\n@f = () -> 1\n')).toThrow("'Pointt' is not a type");
  });
});

describe('a type is', () => {
  it('a builtin', () => expect(() => compileSource('@f = (n Integer, t Text, b Boolean) -> 1\n')).not.toThrow());
  it('a builtin plural after `of`', () => expect(() => compileSource('@f = (xs List[Integer]) -> 1\n')).not.toThrow());
  it('a union with null', () => expect(() => compileSource('@f = (x Integer | null) -> 1\n')).not.toThrow());
  it('a function type, its field names aside', () => expect(() => compileSource('@f = (cb (n: Integer) -> (r: Text)) -> 1\n')).not.toThrow());
  it('a cell\'s type', () => expect(() => compileSource('n *Integer = 1\n@f = () -> n\n')).not.toThrow());
  it('a `type` the file declares', () => expect(() => compileSource('term Point(Integer)\n@f = (p Point) -> 1\n')).not.toThrow());
  it('a declared type after `of`', () => expect(() => compileSource('term Point(Integer)\n@f = (ps List[Point]) -> 1\n')).not.toThrow());
  it('a class', () => expect(() => compileSource('C = () -> *{ @ping = () -> 1 }\n@f = {\n  c C = C()\n  return c.ping()\n}\n')).not.toThrow());
  it('a public class, as `@C`', () => expect(() => compileSource('@Pub = () -> *{}\n@go = (p @Pub) -> { return 1 }\n')).not.toThrow());
  it('a writing class, without its `!`', () => expect(() => compileSource('use Log = "./log" as { note. () => . }\nW! = () -> *{\n  Log.note...\n  @one = () -> 1\n}\n@f! = {\n  w W = W!()\n  return w.one()\n}\n')).not.toThrow());
  it('`class`', () => expect(() => compileSource('C = () -> *{\n  @peer *class | null = null\n  @f = () -> 1\n}\n@g = () -> 1\n')).not.toThrow());
  it('a type a dependency\'s document declares, through it', () => expect(() => compileSource('use Svc = "./svc"\n@f = (p Svc::Point) -> p.x\n', remotes)).not.toThrow());
  it('a class a dependency\'s document declares, bare', () => expect(() => compileSource('use Svc = "./svc"\nread = (w Counter) -> { return w.get() }\n@f = () -> 1\n', remotes)).not.toThrow());
  it('a type a document written here declares', () => expect(() => compileSource('use Svc = "./svc" as { term Point(x: Integer)\n  n () -> (Point) }\n@f = (p Svc::Point) -> 1\n')).not.toThrow());
  it('in a constructor profile', () => expect(() => compileSource('use Svc = "./svc" as (n: Integer) -> *{ get () -> (Integer) }\n@f = () -> 1\n')).not.toThrow());
});
