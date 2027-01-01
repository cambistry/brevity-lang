import { compileTree } from '../helpers.js';

// A header is its body's constructor: its names are the scope outside the body it heads. A type or a
// class declared in that body, at any depth, isn't there for its params; a type is never declared
// again inside its scope; a `use` binds a name no class or actor binds again
// (notes/a-header-s-types-come-from-outside-its-body-2026-12-18.md).
describe("a header's types come from outside its body — compile errors", () => {
  const outside = "which the body its header heads declares: a header's types come from outside the body it heads";

  it("a file's header param typed by a type the file declares, bare or in a List", () => {
    expect(() => compileTree(`
      *(
        coords: *Point
      ) -->
      term Point(Integer, Integer)
      @shift. = (dx Integer, dy Integer) -> {
        coords <- Point(dx, dy)
      }
    `)).toThrow(`'coords' is typed 'Point', ${outside}`);
    expect(() => compileTree(`
      *(
        ps: *List[Point]
      ) -->
      term Point(Integer, Integer)
      @n = { return List.size(ps) }
    `)).toThrow(`'ps' is typed 'Point', ${outside}`);
  });

  it("a class's header param typed by a type the class declares", () => {
    expect(() => compileTree(`
      Box = *(p: *P) -->
        term P(Integer)
        @get = { return 1 }
      end Box
      @go = { return 1 }
    `)).toThrow(`'p' is typed 'Box::P', ${outside}`);
  });

  it('a type declared deeper in the body: in a class of a file, in a class of a class', () => {
    expect(() => compileTree(`
      *(p: *Box::P) -->
      Box = *() -->
        term P(Integer)
      end Box
      @go = { return 1 }
    `)).toThrow(`'p' is typed 'Box::P', ${outside}`);
    expect(() => compileTree(`
      Box = *(p: *Inner::P) -->
        Inner = *() -->
          term P(Integer)
        end Inner
      end Box
      @go = { return 1 }
    `)).toThrow(`'p' is typed 'Box::Inner::P', ${outside}`);
  });

  it('a class declared in the body', () => {
    expect(() => compileTree(`
      *(b: Box) -->
      Box = *() -->
        @get = { return 1 }
      end Box
      @go = { return 1 }
    `)).toThrow(`'b' is typed 'Box', ${outside}`);
    expect(() => compileTree(`
      Box = *(i: Inner) -->
        Inner = *() -->
          @get = { return 1 }
        end Inner
      end Box
      @go = { return 1 }
    `)).toThrow(`'i' is typed 'Inner', ${outside}`);
  });

  it('a term declared again inside a class, at its line', () => {
    expect(() => compileTree(`
      term P(Integer)
      Box = *(p: *P) -->
        term P(Text)
      end Box
      @go = { return 1 }
    `)).toThrow("Duplicate type declaration: 'P' is declared in 'Box' and in the file around it: a type isn't declared again inside its scope (line 4)");
  });

  it('a class or an actor, private or public, of a use\'s name', () => {
    for (const binding of [
      'Box = *() -->\n        @get = { return 1 }\n      end Box',
      'Box = actor {\n        @get = { return 1 }\n      }',
      '@Box = actor {\n        @get = { return 1 }\n      }',
    ]) {
      expect(() => compileTree(`
        use Box = "./box" as {
          get () -> (Integer)
        }
        ${binding}
        @go = { return 1 }
      `)).toThrow("'Box' is bound by 'use' in this file, so it can't be bound or assigned again here");
    }
  });

  it("a term of a use's name, or of a member it destructures, at the file's level or in a class", () => {
    expect(() => compileTree(`
      use P = "./p" as { f () -> (Integer) }
      term P(Integer)
      @go = { return 1 }
    `)).toThrow("'P' is bound by 'use' in this file, so it can't be bound or assigned again here");
    expect(() => compileTree(`
      use P = "./p" as { f () -> (Integer) }
      Box = () -> *{
        term P(Integer)
        @get = { return 1 }
      }
      @go = { return 1 }
    `)).toThrow("'P' is bound by 'use' in this file, so it can't be bound or assigned again here");
    expect(() => compileTree(`
      use (:f) = "./p" as { f () -> (Integer) }
      term f(Integer)
      @go = { return 1 }
    `)).toThrow("'f' is bound by 'use' in this file, so it can't be bound or assigned again here");
  });

  it("a class's bind or cell of a use's name", () => {
    for (const bind of ['p = 3', 'p *Integer = 0']) {
      expect(() => compileTree(`
        use p = "./p" as { f () -> (Integer) }
        Box = () -> *{
          ${bind}
          @get = { return 1 }
        }
        @go = { return 1 }
      `)).toThrow("'p' is bound by 'use' in this file, so it can't be bound or assigned again here");
    }
  });
});

describe("a header's types come from outside its body", () => {
  it("a class's header names the file's type, its own class and a sibling class", () => {
    const tree = compileTree(`
      term P(Integer)
      K = *() -->
        @get = { return 1 }
      end K
      Box = *(p: *P, b: Box?, k: K) -->
        @get = { return 1 }
      end Box
      @go = { return 1 }
    `);
    const box = tree.actors.find(a => a.name === 'Box');
    expect(box.initParams.map(p => [p.name, p.typeEnc])).toEqual([['p', ':P'], ['b', ['=or', ':~Box', null]], ['k', ':~K']]);
  });

  it('sibling classes each declare a type of one name', () => {
    expect(() => compileTree(`
      A = *() -->
        term P(Integer)
        @get = { return 1 }
      end A
      B = *() -->
        term P(Text)
        @get = { return 1 }
      end B
      @go = { return 1 }
    `)).not.toThrow();
  });
});
