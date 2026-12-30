import { expectBehavior } from '../helpers.js';

// A List of Anything holds no null: at a param and by `as`. A bare List (`List[Anything?]`) holds one.
describe('a null element in a List of Anything', () => {
  const script = `
    @door = (xs List[Anything]) -> List.size(xs)
    @bare = (xs List) -> List.size(xs)
    @as = (xs List) -> {
      ys List[Anything] = xs as List[Anything]
      return List.size(ys)
    }
  `;

  it('is refused at the param and by as; a bare List takes it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { door: [1, null] }, ty: ['%t', 'List', ['Integer', 'null']], fr: 'c' } },
      { output: { id: '1', ex: { door: 'unhandled' }, to: 'c' } },
      { input: { id: '2', op: { bare: [1, null] }, ty: ['%t', 'List', ['Integer', 'null']], fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { as: [1, null] }, ty: ['%t', 'List', ['Integer', 'null']], fr: 'c' } },
      { output: { id: '3', ex: { as: 'as List[Anything]: got List' }, to: 'c' } },
      { input: { id: '4', op: { door: [1, 'a'] }, ty: ['%t', 'List', ['Integer', 'Text']], fr: 'c' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 'c' } });
  });
});
