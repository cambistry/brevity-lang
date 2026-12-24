import { expectBehavior } from '../helpers.js';

// An arg's `as` checks the value where it stands, as a bind's does: one that isn't the type is
// refused, never passed on as the type's default.
describe('as on a value in an argument', () => {
  const script = `
    @un = (x Integer | Text) -> Text.size(x as Text)
    @first = (n Integer) -> {
      xs List[Integer | Text] = [n, "ab"]
      return Text.size(List.first(xs) as Text)
    }
    K = (x Integer | Text) -> *{
      @size = { return Text.size(x as Text) }
    }
    @cls = (n Integer) -> K(n).size()
  `;

  it('a value of the type, passed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { un: 'abc' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('one that isn\'t, refused', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { un: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', ex: { un: 'as Text: got Integer' }, to: 'c' } },
    );
  });

  it('a call\'s value, refused', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { first: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', ex: { first: 'as Text: got Integer' }, to: 'c' } },
    );
  });

  it('in a class\'s function, refused', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { cls: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', ex: { cls: 'error' }, to: 'c' } },
    );
  });
});
