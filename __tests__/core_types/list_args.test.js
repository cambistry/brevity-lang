import { expectBehavior } from '../helpers.js';

// A list sent as an arg arrives as a list: the handler's arrival check reads the
// wire array into the List type (src/as_check.js checkParams), nested lists too.

describe('a list arg from the wire', () => {
  const script = `
    @sum = (xs List[Integer]) -> {
      r Integer = reduce(0, xs) (acc Integer, x Integer) -> { acc + x }
      return r
    }
    @size = (xs List[Text]) -> List.size(xs)
    @echo = (xs List[Text]) -> xs
    @flat = (xss List[List[Integer]]) -> List.flatten(xss)
    @innerSize = (xss List[List[Integer]]) -> List.size(List.first(xss) ?? [])
  `;

  it('is a list to reduce over', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { sum: [1, 2, 3] }, ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('is a list to a List function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { size: ['a', 'b', 'c'] }, ty: ['%t', 'List', ['Text', 'Text', 'Text']], fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('goes back out as the list it came in as', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { echo: ['a', 'b'] }, ty: ['%t', 'List', ['Text', 'Text']], fr: 'c' } },
      { output: { id: '1', re: ['a', 'b'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });

  it('nested: each inner list is a list', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { flat: [[1, 2], 3] }, ty: ['%t', 'List', [['%t', 'List', ['Integer', 'Integer']], ['%t', 'List', 'Integer']]], fr: 'c' } },
      { output: { id: '1', re: [1, 2, 3], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: { innerSize: [[4, 5, 6], 7] }, ty: ['%t', 'List', [['%t', 'List', ['Integer', 'Integer', 'Integer']], ['%t', 'List', 'Integer']]], fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});
