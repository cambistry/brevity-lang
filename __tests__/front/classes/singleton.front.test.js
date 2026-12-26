import { compileTree } from '../helpers.js';

describe('a singleton reading a cell declared below it — validation', () => {
  it('is an error', () => {
    expect(() => compileTree('counter = actor {\n  seen Integer = offset\n  @get = { return seen }\n}\noffset *Integer = 100\n@go = { return 1 }\n'))
      .toThrow(/'offset' is read before its declaration \(by 'counter'\) — declare 'offset' above it/);
  });

  it('for a public singleton too', () => {
    expect(() => compileTree('@counter = actor {\n  seen Integer = offset\n  @get = { return seen }\n}\noffset *Integer = 100\n@go = { return 1 }\n'))
      .toThrow(/'offset' is read before its declaration \(by '@counter'\)/);
  });

  it('in a class', () => {
    expect(() => compileTree('Box = (seed Integer) -> *{\n  tally = actor {\n    t Integer = late + seed\n    @get = { return t }\n  }\n  late *Integer = 1\n  @get = { return 1 }\n}\n@go = { return 1 }\n'))
      .toThrow(/'late' is read before its declaration \(by 'tally'\)/);
  });

  it('a singleton calling one declared below it', () => {
    expect(() => compileTree('b = actor {\n  w Integer = a.v()\n  @w = { return w }\n}\na = actor {\n  @v = { return 1 }\n}\n@go = { return 1 }\n'))
      .toThrow(/'a' is read before its declaration \(by 'b'\)/);
  });
});

describe('inline singleton compile errors', () => {
  it('a one-line actor needs its statement on the same line', () => {
    expect(() => compileTree(`
      s = actor ->
        @get = { return 1 }
    `)).toThrow("'actor ->' takes a statement on the same line");
  });

  it('an unnamed actor literal is an error', () => {
    expect(() => compileTree(`
      @go = () -> 1
      C = () -> *{
        actor {
          @get = { return 1 }
        }
      }
    `)).toThrow("An inline singleton is named: 'name = actor { … }'");
  });

  it('a singleton is not an overload clause', () => {
    expect(() => compileTree(`
      s << actor {
        @get = { return 1 }
      }
    `)).toThrow("Singleton 's' can't be an overload clause");
  });
});
