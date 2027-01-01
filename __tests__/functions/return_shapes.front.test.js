import { extract } from '../../index.js';
import { documentShape } from '../../src/service_doc.js';

// A function's return paths can differ. Its doc shows them all, and a caller's annotation
// has to hold for every one.

describe('generated docs', () => {
  it('merges paths with the same slots', () => {
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return "x"
      }
    `).interface.service.public.f).toEqual(['=f', { args: 'Boolean', re: ['=or', 'Integer', 'Text'], writes: false }]);
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return 1 }
        return 2
      }
    `).interface.service.public.f).toEqual(['=f', { args: 'Boolean', re: 'Integer', writes: false }]);
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return n: 1 }
        return n: "x"
      }
    `).interface.service.public.f).toEqual(['=f', { args: 'Boolean', re: { n: ['=or', 'Integer', 'Text'] }, writes: false }]);
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return 1, n: 2 }
        return "x", n: "y"
      }
    `).interface.service.public.f).toEqual(['=f', { args: 'Boolean', re: ['=', ['=or', 'Integer', 'Text'], { n: ['=or', 'Integer', 'Text'] }], writes: false }]);
  });

  it('merges a union it finds, without repeating a member', () => {
    expect(extract(`
      @f = (b Boolean, x Integer | Text) -> {
        if b { return x }
        return 1
      }
    `).interface.service.public.f).toEqual(['=f', { args: ['=', 'Boolean', ['=or', 'Integer', 'Text']], re: ['=or', 'Integer', 'Text'], writes: false }]);
  });

  it('alternates paths with different slots', () => {
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return a: 1, c: 2 }
        return 3, n: "x"
      }
    `).interface.service.public.f).toEqual(['=f', { args: 'Boolean', re: ['=or', { a: 'Integer', c: 'Integer' }, ['=', 'Integer', { n: 'Text' }]], writes: false }]);
    expect(extract(`
      @f = (b Boolean) -> {
        if b { return 1, 2 }
        return 3
      }
    `).interface.service.public.f).toEqual(['=f', { args: 'Boolean', re: ['=or', ['=', 'Integer', 'Integer'], 'Integer'], writes: false }]);
  });

  it('keeps self last', () => {
    expect(extract(`
      @a *Integer = 0
      @f! = (b Boolean, c Boolean) -> {
        @a <- 1
        if b { return 1 }
        if c { return "x" }
        return self
      }
    `).interface.service.public['f!'])
      .toEqual(['=f', { args: ['=', 'Boolean', 'Boolean'], re: ['=or', ['=or', 'Integer', 'Text'], ':*'], writes: true }]);
    expect(extract(`
      @a *Integer = 0
      @f! = (b Boolean, c Boolean) -> {
        @a <- 1
        if b { return self }
        if c { return p: 1 }
        return 2
      }
    `).interface.service.public['f!'])
      .toEqual(['=f', { args: ['=', 'Boolean', 'Boolean'], re: ['=or', { p: 'Integer' }, 'Integer', ':*'], writes: true }]);
  });

  it('a path it can\'t infer widens to Anything, positionally', () => {
    const source = `
      @g = (b Boolean) -> {
        x = other(b)
        if b { return x }
        return 3
      }
      other = (b Anything) -> { return b }
    `;
    expect(extract(source).interface.service.public.g).toEqual(['=f', { args: 'Boolean', re: 'Anything', writes: false }]);
  });

  it("a braced body's tail value is its reply", () => {
    expect(extract(`
      @f = (s Text) -> {
        d Text | null = s
        d != null
      }
    `).interface.service.public.f).toEqual(['=f', { args: 'Text', re: 'Boolean', writes: false }]);
  });
});

describe('reading a doc', () => {
  it('states every shape', () => {
    const { f, g } = documentShape({ public: {
      f: ['=f', { re: ['=or', 'Integer', { a: 'Text' }], writes: false }],
      g: ['=f', { re: ['=or', 'Integer', 'Text', ':*'], writes: true }],
    } });
    expect(f[0].returnAlternatives).toEqual([
      [expect.objectContaining({ typeEnc: 'Integer', positional: true })],
      [expect.objectContaining({ name: 'a', typeEnc: 'Text' })],
    ]);
    expect(f[0].returns).toEqual(f[0].returnAlternatives[0]);
    expect(g[0].returnsSelf).toBe(true);
    expect(g[0].returnAlternatives).toHaveLength(2);
  });

  it('round-trips a generated doc', () => {
    const service = extract(`
      @f = (b Boolean) -> {
        if b { return a: 1 }
        return 2
      }
    `).interface.service;
    expect(documentShape(service).f[0].returnAlternatives).toHaveLength(2);
  });
});
