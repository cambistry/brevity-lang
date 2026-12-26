import { extract } from '../../index.js';

describe('file-class header — lineal params land as file params', () => {
  // The lineal and braced headers must produce the same AST: scalar params
  // are FileParam entries in \`dependencies\` (rendered in the params document),
  // not params on the file actor.
  it('lineal and braced headers yield identical dependencies', () => {
    const lineal = extract(`
      *(
        name: Text
        n Integer
      ) -->

      @get = () -> name
    `);
    const braced = extract(`
      ( name: Text, n Integer ) -> *{
        @get = () -> name
      }
    `);
    expect(lineal.ast.dependencies).toEqual(braced.ast.dependencies);
    expect(lineal.interface.params).toBe(braced.interface.params);
  });
});
