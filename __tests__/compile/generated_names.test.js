import { compileSource } from '../helpers.js';

// The names a compile makes up are numbered within the program (src/name_counters.js), so a
// file's generated code is its source's alone, whatever was compiled before it: opre reuses a
// binary while the code it was built from is unchanged (opre/kept_builds.mjs).
const pair = `
  f = (p (x: Integer, y: Integer)) -> p.x
  @g = (n Integer) -> f((x: n, y: 2))
  @h = (n Integer) -> { return pair: (x: n, y: 1) }
`;
const other = `
  @k = (n Integer) -> { return pair: (x: n, y: 3) }
`;

describe('generated names', () => {
  it('a file compiled again, after another, generates the same code', () => {
    const first = compileSource(pair).output;
    compileSource(other);
    expect(compileSource(pair).output).toBe(first);
  });
});
