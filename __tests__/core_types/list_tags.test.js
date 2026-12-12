import { expectBehavior } from '../helpers.js';

// A List replied goes out tagged as a List, a type the file declares or not: by its elements'
// type where the compiler knows it (a call's reply among them), else by the tag its values share.
describe('a List replied, in a file that declares a type', () => {
  const script = `
    term T(n: Integer)
    f = () -> 10
    k = (x Anything) -> [x, 3]
    @call = { return [f(), 3] }
    @untyped = { return k(5) }
  `;

  it('a List holding a call is a List of what the call replies', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'call', from: 'c' } },
      { output: { id: '1', re: [10, 3], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('a List typed by nothing is tagged a List of its values\' tag, never as the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'untyped', from: 'c' } },
      { output: { id: '1', re: [5, 3], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });
});
