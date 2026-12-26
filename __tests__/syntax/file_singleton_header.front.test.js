import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// The file actor
//
// A file that doesn't open with a constructor form is an actor, built once by its
// host at load. It needs no header; its DI is its `use` statements
// (__tests__/syntax/use.test.js). It may open with `actor {` and close with `}`.
// The `**` header and `( DI ) actor { }` are retired.
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  use Remote = "Remote" as { get () -> (Integer) }
  use name Text = name
  use n Integer = size
  @get = () -> name
`;

describe('file actor — forms', () => {
  it('no header and actor { body } yield identical dependencies', () => {
    const bare = extract(script);
    const delimited = extract(`
      actor {
        use Remote = "Remote" as { get () -> (Integer) }
        use name Text = name
        use n Integer = size
        @get = () -> name
      }
    `);
    expect(bare.ast.dependencies).toEqual(delimited.ast.dependencies);
    expect(bare.interface.params).toBe(delimited.interface.params);
  });

  it('a named param in `use` is the same entry as in a `*` header', () => {
    expect(extract('use name Text = name\nuse n Integer = size\n@get = () -> name\n').ast.dependencies)
      .toEqual(extract(`
      *(
        name: Text
        size: n Integer
      ) -->
      @get = () -> name
    `).ast.dependencies);
  });
});

describe('file singleton header — kind', () => {
  it('a file with `use` is a singleton', () => {
    expect(extract(script).ast.fileKind).toBe('singleton');
  });

  it('a headerless file is a singleton', () => {
    expect(extract('@get = () -> 1\n').ast.fileKind).toBe('singleton');
  });

  it('a `*` header makes a factory', () => {
    expect(extract(`
      *(
        n Integer
      ) -->
      @get = () -> n
    `).ast.fileKind).toBe('factory');
  });
});

// A `*` header is a factory: its entries are `new`'s params. DI is the host
// filling in a singleton at load, so a factory takes none.
describe('factory header — no DI', () => {
  const refused = /A '\*' file header is a factory's params and takes no DI/;

  it('refuses a service in a lineal header', () => {
    expect(() => extract(`
      *(
        "./svc": Svc { get () -> (Integer) }
      ) -->
      @get = () -> 1
    `)).toThrow(refused);
  });

  it('refuses a bare path in a lineal header', () => {
    expect(() => extract(`
      *(
        "./svc": Svc
      ) -->
      @get = () -> 1
    `)).toThrow(refused);
  });

  it('refuses a declared constructor in a lineal header', () => {
    expect(() => extract(`
      *(
        "./svc": Svc (a: Integer) -> *{ get () -> (Integer) }
      ) -->
      @get = () -> 1
    `)).toThrow(refused);
  });

  it('refuses a destructure in a lineal header', () => {
    expect(() => extract(`
      *(
        HTML: (:div)
      ) -->
      @get = () -> 1
    `)).toThrow(refused);
  });

  it('refuses a path shorthand in a lineal header', () => {
    expect(() => extract(`
      *(
        :document
      ) -->
      @get = () -> 1
    `)).toThrow(refused);
  });

  it('refuses an untyped key in a lineal header', () => {
    expect(() => extract(`
      *(
        HTML: Html
      ) -->
      @get = () -> 1
    `)).toThrow(refused);
  });

  it('refuses DI in a delimited header', () => {
    expect(() => extract('( "./svc": Svc, n Integer ) -> *{\n  @get = () -> n\n}\n')).toThrow(refused);
  });

  it('names the entry and points to `use`', () => {
    expect(() => extract(`
      *(
        n Integer
        "./svc": Svc
      ) -->
      @get = () -> n
    `))
      .toThrow(`A '*' file header is a factory's params and takes no DI ('"./svc"') — declare DI with 'use' in the constructor body`);
  });

  it('the same DI is fine in a `use`', () => {
    expect(() => extract(`
      use Svc = "./svc" as { get () -> (Integer) }
      @get = () -> 1
    `)).not.toThrow();
    expect(() => extract(`
      use Svc = "./svc"
      @get = () -> 1
    `)).not.toThrow();
    expect(() => extract(`
      use Svc = "./svc" as (a: Integer) -> *{ get () -> (Integer) }
      @get = () -> 1
    `)).not.toThrow();
    expect(() => extract(`
      use :div = HTML
      @get = () -> 1
    `)).not.toThrow();
    expect(() => extract(`
      use document
      @get = () -> 1
    `)).not.toThrow();
    expect(() => extract(`
      use Html = HTML
      @get = () -> 1
    `)).not.toThrow();
  });
});

// A singleton file that declares `new` is a class, as any singleton is. Its `new =`
// closes over the file's members. Its lineal body is an ordinary one: it runs, blank lines
// and all, to its closer, \`end new\`.
// See notes/use-di-2026-11-17.md and notes/class-singleton-forms-2026-11-13.md.
const classFile = String.raw`
  count *Integer = 10
  @total = () -> count

  @make = {
    c = new(5)
    x Integer = c.n()
    return x
  }

  @viaLate = {
    c = new(1)
    x Integer = c.late()
    return x
  }

  new = *(
    seed Integer
  ) -->
    n Integer = count + seed
    @n = { return n }

    @late = { return seed }
  end new

  @after = () -> count
  @new = (n Integer) -> n + 100
  @viaNew = { return @new(1) }
`;

describe('file with `new =`', () => {
  it('is a class', () => {
    expect(extract(classFile).ast.fileKind).toBe('class');
  });

  it('is a class with a `use` too', () => {
    expect(extract(String.raw`
      use document

      count *Integer = 10
      @total = () -> count

      @make = {
        c = new(5)
        x Integer = c.n()
        return x
      }

      @viaLate = {
        c = new(1)
        x Integer = c.late()
        return x
      }

      new = *(
        seed Integer
      ) -->
      n Integer = count + seed
      @n = { return n }
      \
      @late = { return seed }

      @after = () -> count
      @new = (n Integer) -> n + 100
      @viaNew = { return @new(1) }
    `).ast.fileKind).toBe('class');
  });

  it('a file declares `new` once', () => {
    expect(() => extract('new = (a Integer) -> *{\n  @a = () -> a\n}\nnew = (b Integer) -> *{\n  @b = () -> b\n}\n'))
      .toThrow("A file declares 'new' once");
  });
});
