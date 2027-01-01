import { compileTree } from '../helpers.js';

const HOST = {
  public: {
    node: ['=f', { args: 'Anything', re: ':node', writes: false }],
  },
};

const remotes = [{ path: 'Scene', service: HOST }];

describe('a quoted attribute value refuses', () => {
  it('an unclosed hole', () => {
    expect(() => compileTree(`
      use :node = "Scene"
      @make = () -> <node title="a {{ b"></node>
    `, { remotes })).toThrow(/Unterminated '\{\{'/);
  });

  it('a hole in a handler', () => {
    expect(() => compileTree(`
      use :node = "Scene"
      color *Text = "red"
      @make = () -> <node onclick="{{ color }}"></node>
    `, { remotes })).toThrow(/takes a handler/);
  });
});
