import { compileSource, expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// After a named param's colon:
//   key: local Type   — rename: the caller passes `key`, the body sees `local`
//   key: X            — X is a type when one by that name is in scope,
//                       otherwise the param's local, its type its default's
//                       (a function's params are written: with none, refused)
// A type name in scope is reserved: no param may share it. In scope: built-ins,
// the file's `::` types and classes, and every name the header binds.
// ═══════════════════════════════════════════════════════════════════════════════

describe('named param — rename', () => {
  const script = `
    type Point(Integer, Integer)
    typed = (key: k Integer) -> { k + 1 }
    lone = (p: Point) -> {
      (x, y) = ...p
      x + y
    }
    @typed = { r Integer = typed(key: 41); return result: r }
    @lone = { r Integer = lone(p: Point(1, 2)); return result: r }
  `;

  // A published param and a file param, renamed, in one header.
  const header = `
    *(
      @label: l Text
      limit: n Integer
    ) -->
    @get = () -> n
  `;

  it('typed rename runs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typed', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ result: 42 }] }) },
    );
  });

  it('a lone name, no such type, is a local with no type: refused', () => {
    expect(() => compileSource(`
      generic = (key: k) -> { k * 2 }
      @generic = { r Integer = generic(key: 21); return result: r }
    `)).toThrow("Param 'k' of 'generic' needs a type");
  });

  it('a lone name that is a type in scope is the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lone', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [{ result: 3 }] }) },
    );
  });

  it('a lone name with a default is a local; the default gives its type', () => {
    expect(() => compileSource(`
      f = (n: k = 5) -> { k + 1 }
      @test = { r Integer = f(); return result: r }
    `)).not.toThrow();
  });

  it('a public handler rename needs a type', () => {
    expect(() => compileSource('@f = (a: b) -> b\n')).toThrow(/Public function param 'a: b' requires a type annotation/);
    expect(() => compileSource('@f = (a: b Integer) -> b\n')).not.toThrow();
  });

  it('a published class param renames', async () => {
    const actor = await createActor(header, { constructorArgs: { label: 'hi', limit: 7 } });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'label', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: ['hi'], to: 'c' }) },
    );
  });

  it('a file param renames', async () => {
    const actor = await createActor(header, { constructorArgs: { label: 'hi', limit: 7 } });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'get', from: 'c' } },
      { output: expect.objectContaining({ id: '1', re: [7], to: 'c' }) },
    );
  });

  it('a keyed ref param renames', () => {
    expect(() => compileSource(`
      Wrapper = *(child: inner *) -> { @x = () -> 1 }
      @test = () -> 1
    `)).not.toThrow();
  });
});

describe('named param — a misspelt type', () => {
  it('reads as a rename; using the key says so', () => {
    expect(() => compileSource(`
      f = (limit: Intger) -> { limit + 1 }
      @test = () -> 1
    `)).toThrow(/'Intger' is not declared or imported, so 'limit: Intger' names the param's local 'Intger' and leaves 'limit' unbound/);
  });
});

describe('type names are reserved', () => {
  it('a param may not share the name of a built-in', () => {
    expect(() => compileSource(`
      f = (Integer Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a param may not share the name of a :: type', () => {
    expect(() => compileSource(`
      type Point(Integer)
      f = (Point Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a param may not share the name of a class', () => {
    expect(() => compileSource(`
      Box = *{ @x = () -> 1 }
      f = (Box Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a param may not share the name of a named param', () => {
    expect(() => compileSource(`
      type Point(Integer)
      f = (Point: Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a param may not share the name of a rename local', () => {
    expect(() => compileSource(`
      type Point(Integer)
      f = (p: Point Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/has the name of a type in scope/);
  });

  it('a header binding is a type in scope', () => {
    expect(() => compileSource(`
      use Thing = "./thing"
      f = (Thing Integer) -> { 1 }
      @test = () -> 1
    `)).toThrow(/Param 'Thing' has the name of a type in scope/);
  });
});

describe('single name in parens', () => {
  it('alone, it is the type: `key: (k)` is a named param typed `(k)`', () => {
    expect(() => compileSource('f = (key: (k)) -> { key }\n@test = () -> 1\n')).toThrow("'k' is not a type");
  });

  it('a function-typed param keeps its parens', () => {
    expect(() => compileSource(`
      f = (cb: (Integer) -> (Integer)) -> { cb(1) }
      @test = () -> 1
    `)).not.toThrow();
  });
});
