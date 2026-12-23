import { compileSource } from '../helpers.js';

// A builtin namespace (`Text`, `Blob`, `GraphemeText`, `List`, `Math`, `Integer`,
// `Float`, `Decimal`) called by name answers only its own methods. A name the file
// binds itself — a dependency, an actor, a param, a local — is that binding instead.

describe('namespace methods — what a builtin answers', () => {
  it('a method the namespace has', () => {
    expect(() => compileSource('@go = () -> Text.upper("hi")\n')).not.toThrow();
  });

  it('a member read without a call names one of its methods too', () => {
    expect(() => compileSource('@go = () -> Math.pi\n')).not.toThrow();
  });
});

describe('namespace methods — a name the file binds', () => {
  it('an actor named like a namespace', () => {
    expect(() => compileSource('Math = actor {\n  @double = (n Integer) -> n * 2\n}\n@go = { return Math.double(2) }\n')).not.toThrow();
  });
});
