import { compileTree, functionIn, printBinds } from '../helpers.js';

// A document written for a dependency (`use Model = "./model" as { … }`) names its own types bare,
// and each is the type the dependency declares: its address through it (`./model:Face`), as a
// supplied document's is. So a reply of one types what it's bound to, and its fields are read.
describe("a written document's own type", () => {
  const tree = compileTree(`
    use Model = "./model" as {
      term Face(title: Text, badges: List[Text])
      face (Text) -> (Face)
    }
    @go = {
      f = Model.face("a")
      t = f.title
      return t
    }
    @typed = {
      f Model::Face = Model.face("a")
      return f
    }
  `);

  it('types an untyped bind of its reply, and the bind\'s field', () => {
    expect(printBinds(functionIn(tree, '@go').body, ['f', 't'])).toEqual(['f ./model:Face', 't Text']);
  });

  it('is the type named through the dependency', () => {
    expect(printBinds(functionIn(tree, '@typed').body, ['f'])).toEqual(['f ./model:Face declared']);
  });
});
