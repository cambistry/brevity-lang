import { compileTree } from '../helpers.js';
import { documentDocument, jsDocument } from '../../../src/codegen/browser/runtime.js';

describe('document grants no eval', () => {
  const remotes = [{ path: 'document', service: documentDocument }, { path: 'JS', service: jsDocument }];

  it('document.eval is not a function of document', () => {
    expect(() => compileTree(`
      use document
      result Text = document.eval("1 + 2")
    `, { remotes })).toThrow(/'document' has no function 'eval'/);
  });
});
