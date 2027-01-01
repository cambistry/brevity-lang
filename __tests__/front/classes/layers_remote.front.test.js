import { compileTree } from '../helpers.js';

describe('instance layers in another file — compile errors', () => {
  it('a diamond of instance layers', () => {
    expect(() => compileTree(`
      use :P = "lib"
      use :Q = "lib"
      R = P ^ Q ^ *{
        super[P]()
        super[Q]()
      }
      @go = () -> 1
    `, {
      remotes: [{ path: 'lib', service: {
        ':S': {
          public: { $new: ['=f', { re: ['&', ':S'], writes: false }] },
          instance: { protected: { '~s': ['=f', { re: 'Integer', writes: false }] } },
        },
        ':P': {
          extends: [':S'],
          public: { $new: ['=f', { re: ['&', ':P'], writes: false }] },
          instance: { protected: { '~s': ['=f', { re: 'Integer', writes: false }] } },
        },
        ':Q': {
          extends: [':S'],
          public: { $new: ['=f', { re: ['&', ':Q'], writes: false }] },
          instance: { protected: { '~s': ['=f', { re: 'Integer', writes: false }] } },
        },
      } }],
    })).toThrow("'R' extends 'P' and 'Q', which both extend 'S': a diamond of instance layers isn't supported yet");
  });
});
