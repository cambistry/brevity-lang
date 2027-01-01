import { compileTree } from '../helpers.js';

const remotes = [{ path: 'w', service: { public: {
  total: ['=f', { re: 'Integer' }],
  peek: ['=f', { re: 'Integer', writes: false }],
  pop: ['=f', { re: 'Integer', writes: true }],
  note: ['=f', { args: 'Text', writes: 'untracked' }],
  scale: ['=f', { args: ['=', 'Integer', { by: ['=opt', 'Integer'] }], re: { n: 'Integer' }, writes: false }],
} } }];

describe('a JSON document in remotes', () => {
  it('an op that writes: only from a function with a bang', () => {
    expect(() => compileTree('use W = "w"\n@go = { x Integer = W.pop(); return x }\n', { remotes }))
      .toThrow("'@go' writes (W.pop(…)), so it must be named '@go!' or '@go.'");
  });

  it('an op the document has no entry for', () => {
    expect(() => compileTree('use W = "w"\n@go = { x Integer = W.missing(); return x }\n', { remotes }))
      .toThrow("'W' has no function 'missing'. Available: total, peek, pop, note, scale");
  });

  it('a reply bound as another type', () => {
    expect(() => compileTree('use W = "w"\n@go = { x Text = W.peek(); return x }\n', { remotes }))
      .toThrow("Cannot bind 'x Text' to 'W.peek()' — it can return Integer");
  });

  it('args checked against the signature, an optional named one included', () => {
    expect(() => compileTree('use W = "w"\n@go = { (n: m Integer) = W.scale("a"); return m }\n', { remotes }))
      .toThrow("'W.scale()' arguments don't match any signature: (Integer, by: Integer). positional arg 1: expected Integer, got Text");
  });

  it('a type that is no encoding is an error where the document is read', () => {
    const doc = (sig) => [{ path: 'w', service: { public: { f: [sig] } } }];
    expect(() => compileTree('use W = "w"\n@go = { x Integer = W.f(); return x }\n', { remotes: doc({ args: [{ k: { '=opt': 'Text' } }], re: ['Integer'], writes: false }) })).toThrow();
    expect(() => compileTree('use W = "w"\n@go = { x Integer = W.f(); return x }\n', { remotes: doc({ re: { '=or': [['Integer'], ['Text']] }, writes: false }) })).toThrow();
  });
});
