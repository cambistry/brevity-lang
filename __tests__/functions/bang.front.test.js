import { parseInterface } from '../../src/parser_interface.js';

describe('effect arrows in signatures', () => {
  it('`untracked` prefixes a doc entry', () => {
    const p = parseInterface(`{
      untracked log *Text
      untracked write. (Text) => .
      untracked set label (Text)
      total () -> (Integer)
    }`);
    expect(p.__untracked).toEqual(['log', 'write.', 'label']);
    expect(p['write.'][0].effect).toBe('write');
  });

  it('a doc entry `untracked (…)` is a function with that name', () => {
    const p = parseInterface('{ untracked () -> (Integer) }');
    expect(p.untracked[0].effect).toBe('read');
    expect(p.__untracked).toBeUndefined();
  });
});
