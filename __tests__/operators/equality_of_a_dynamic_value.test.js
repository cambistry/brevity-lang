import { expectBehavior } from '../helpers.js';

// `==` and `!=` of a dynamic value (Anything, a union, an optional) and a number compare by value:
// values of different kinds are unequal.
describe('equality of a dynamic value and a number', () => {
  const script = `
    @anyEq = (a Anything) -> a == 2.5
    @anyNe = (a Anything) -> a != 2.5
    @unionEq = (a Integer | Text) -> a == 2
    @optEq = (a Integer?) -> a == 2
  `;

  it('is false for a value of another kind, and true for the number itself', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { anyEq: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { anyNe: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: { anyEq: 2.5 }, ty: 'Float', fr: 'c' } },
      { output: { id: '3', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '4', op: { unionEq: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '4', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '5', op: { unionEq: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '6', op: { optEq: null }, ty: 'null', fr: 'c' } },
      { output: { id: '6', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '7', op: { unionEq: '2' }, ty: 'Text', fr: 'c' } },
      { output: { id: '7', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '8', op: { optEq: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '8', re: true, ty: 'Boolean', to: 'c' } });
  });
});
