import { compileTree } from '../helpers.js';

const WIDGET = {
  types: {
    ':Control': [
      {
        'press.': ['%f', { writes: true }],
        'release.': ['%f', { writes: true }],
        'reset.': ['%f', { writes: true }],
        label: ['%opt', 'Text'],
      },
    ],
  },
};

const remotes = [{ path: 'Widget', service: WIDGET }];

describe('cross-module type with reference fields', () => {
  it('rejects a name the service does not export', () => {
    expect(() => compileTree(`
      use Widget
      @handle = (c: Widget::NoSuch) -> ok: 1
    `, { remotes })).toThrow(/not exported by 'Widget'/);
  });
});
