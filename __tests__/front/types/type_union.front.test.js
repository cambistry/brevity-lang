import { compileTree } from '../helpers.js';

describe('Type | null — a plural is not a type', () => {
  it('Integers | null throws', () => {
    expect(() => compileTree(`@test = { x Integers | null = null; return result: 0 }\n`))
      .toThrow();
  });

  it('Texts | null throws', () => {
    expect(() => compileTree(`@test = { x Texts | null = null; return result: 0 }\n`))
      .toThrow();
  });
});

// \`T?\` is \`T | null\`, wherever a type is written; \`?\` binds to the type, tighter than \`*\`.
describe('T? — the same type as T | null', () => {
  it('a `?` after a type argument is the type\'s only when it follows the bracket', () => {
    expect(() => compileTree('c *List[Text] ? = null\n')).toThrow();
  });

  it('`as T??` reads as a nullable type and a stray `?`', () => {
    expect(() => compileTree(`
      @f = (y Text) -> {
        x Text? = null as Text?? y
        return 1
      }
    `)).toThrow("Expected a line break or ';' after a statement, got QUESTION (line 3)");
  });
});

describe('General unions — valid syntax', () => {
  it('a plural in a multi-member union', () => {
    expect(() => compileTree(`@test = { x Integers | Text = 1; return result: 0 }\n`))
      .toThrow();
  });
});

// After a `|`, any type a name may hold: a function type, as before it. A tuple shape types no
// name, alone or in a union (notes/a-tuple-shape-types-only-a-function-2026-12-16.md).
describe('General unions — a member after the bar is any type', () => {
  it('a tuple, in a param: refused', () => {
    expect(() => compileTree(`@f = (x Integer | (Integer, Integer)) -> 1\n`)).toThrow("a name isn't typed by a tuple shape");
  });

  it('a structure, in a cell: refused', () => {
    expect(() => compileTree(`c *Integer | (a: Integer, b: Text) = 1\n@get = () -> 1\n`)).toThrow("a name isn't typed by a tuple shape");
  });

  it('a tuple, in a local: refused', () => {
    expect(() => compileTree(`@test = { x Integer | (Integer, Integer) = 1; return result: 0 }\n`)).toThrow("a name isn't typed by a tuple shape");
  });
});

describe('General unions — call-site assignability', () => {
  it('Boolean literal is rejected by Integer | Text', () => {
    expect(() => compileTree(`
      take = (x Integer | Text) -> result: x as Integer | Text
      @test = () -->
        :result = take(true)
        return :result
      end @test
    `))
      .toThrow(/'Boolean' is not assignable to 'Integer \| Text'/);
  });
});
